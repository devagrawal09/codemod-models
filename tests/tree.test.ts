import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { app, inStep } from "./helpers.ts";

// A stand-in for @tanstack/router-cli that records the options it was run with.
const FAKE_CLI = fileURLToPath(new URL("./fake-tsr", import.meta.url));

const TREE = `/* eslint-disable */
import { Route as rootRouteImport } from './routes/__root'
const rootRouteChildren = {}
export const routeTree = rootRouteImport._addFileChildren(rootRouteChildren)

import type { getRouter } from './router.tsx'
declare module '@tanstack/react-start' {
  interface Register {
    router: Awaited<ReturnType<typeof getRouter>>
  }
}
`;

test("generateRouteTrees gives tsr generate Start's directories, target and the current tree's footer", async () => {
  const run = await inStep(
    app({ "src/routeTree.gen.ts": TREE, "src/router.tsx": "export function getRouter() {}\n" }),
    "return tanstackStart().projects;",
    `  await step("Regenerate route trees", generateRouteTrees(result as any, { cli: ${JSON.stringify(FAKE_CLI)} }));`,
    ["child_process"],
  );
  const written = run.changes["src/routeTree.gen.ts"] as string;
  const [, json] = /^\/\/ generate (.*)\n$/.exec(written)!;
  assert.deepEqual(JSON.parse(json!), {
    routesDirectory: "./src/routes",
    generatedRouteTree: "./src/routeTree.gen.ts",
    target: "react",
    routeTreeFileFooter: [TREE.slice(TREE.indexOf("import type")).trimEnd()],
  });
});

test("without a tree, the footer is the one Start writes", async () => {
  const run = await inStep(
    app({ "src/router.tsx": "export function getRouter() {}\n" }),
    "return tanstackStart().projects[0].router.bundlerOptions.routeTreeFileFooter;",
  );
  assert.deepEqual(run.output, [
    `import type { getRouter } from './router.tsx'
import type { createStart } from '@tanstack/react-start'
declare module '@tanstack/react-start' {
  interface Register {
    ssr: true
    router: Awaited<ReturnType<typeof getRouter>>
  }
}`,
  ]);
});
