import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, stepError } from "./helpers.ts";

test("each package that declares an oRPC core package is a project, deepest first", async () => {
  const run = await inStep(
    {
      "package.json": JSON.stringify({ name: "root", private: true }),
      "apps/web/package.json": JSON.stringify({ dependencies: { "@orpc/client": "^1.15.7", "@orpc/tanstack-query": "^1.15.7" } }),
      "packages/api/package.json": JSON.stringify({ dependencies: { "@orpc/server": "~1.17.0" } }),
    },
    `return orpc().projects.map((p) => [p.dir, p.packages, p.version]);`,
  );
  assert.deepEqual(run.output, [
    ["packages/api", ["@orpc/server"], "1.17.0"],
    ["apps/web", ["@orpc/client", "@orpc/tanstack-query"], "1.15.7"],
  ]);
});

test("another major throws, naming the manifest and checkVersion", async () => {
  const error = await stepError(app({}, { "@orpc/server": "^0.47.0" }), "orpc();");
  assert.match(error, /package\.json: @orpc\/server 0\.47\.0 is major 0; orpc\(\) reads oRPC 1\. Pass \{ checkVersion: false \}/);
});

test("{ checkVersion: false } reads a package that declares another major", async () => {
  const run = await inStep(app({}, { "@orpc/server": "^0.47.0" }), "return orpc({ checkVersion: false }).projects.length;");
  assert.equal(run.output, 1);
});

test("an unknown option throws, listing the known ones", async () => {
  const error = await stepError(app({}), "orpc({ chekVersion: false });");
  assert.match(error, /orpc\(\): unknown option 'chekVersion' \(known: checkVersion\)/);
});
