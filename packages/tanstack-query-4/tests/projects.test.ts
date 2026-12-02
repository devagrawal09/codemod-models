import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, stepError } from "./helpers.ts";

test("each package that declares a Query 4 adapter or the core is a project, with the package new imports come from", async () => {
  const run = await inStep(
    {
      "package.json": JSON.stringify({ name: "root", private: true }),
      "apps/web/package.json": JSON.stringify({ dependencies: { "@tanstack/react-query": "^4.44.0", "@tanstack/query-core": "^4.44.0" } }),
      "apps/admin/package.json": JSON.stringify({ dependencies: { "@tanstack/solid-query": "^4.44.0" } }),
      "packages/api/package.json": JSON.stringify({ dependencies: { "@tanstack/query-core": "^4.44.0" } }),
    },
    `return tanstackQuery().projects.map((p) => [p.dir, p.adapter, p.packageName]);`,
  );
  assert.deepEqual(run.output, [
    ["packages/api", "core", "@tanstack/query-core"],
    ["apps/admin", "solid", "@tanstack/solid-query"],
    ["apps/web", "react", "@tanstack/react-query"],
  ]);
});

test("another major throws, naming the manifest and checkVersion", async () => {
  const error = await stepError(app({}, { "@tanstack/react-query": "^5.90.0" }), "tanstackQuery();");
  assert.match(error, /package\.json: @tanstack\/react-query 5\.90\.0 is major 5; tanstackQuery\(\) reads TanStack Query 4\. Pass \{ checkVersion: false \}/);
});

test("{ checkVersion: false } reads a package that declares another major", async () => {
  const run = await inStep(app({}, { "@tanstack/react-query": "^5.90.0" }), "return tanstackQuery({ checkVersion: false }).projects.length;");
  assert.equal(run.output, 1);
});
