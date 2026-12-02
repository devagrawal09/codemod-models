import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, stepError } from "./helpers.ts";

test("each package that declares better-auth is a project with its version's minor", async () => {
  const run = await inStep(
    {
      "package.json": JSON.stringify({ name: "root", private: true }),
      "packages/auth/package.json": JSON.stringify({ dependencies: { "better-auth": "1.7.16" } }),
      "apps/legacy/package.json": JSON.stringify({ dependencies: { "better-auth": "^1.3.4" } }),
    },
    `return betterAuth().projects.map((p) => [p.dir, p.version, p.minor]);`,
  );
  assert.deepEqual(run.output, [["packages/auth", "1.7.16", 7], ["apps/legacy", "1.3.4", 3]]);
});

test("another major throws, naming the manifest and checkVersion", async () => {
  const error = await stepError(app({}, { "better-auth": "^0.8.7" }), "betterAuth();");
  assert.match(error, /package\.json: better-auth 0\.8\.7 is major 0; betterAuth\(\) reads Better Auth 1\. Pass \{ checkVersion: false \}/);
});

test("{ checkVersion: false } reads a package that declares another major", async () => {
  const run = await inStep(app({}, { "better-auth": "^0.8.7" }), "return betterAuth({ checkVersion: false }).projects.length;");
  assert.equal(run.output, 1);
});

test("an unknown option throws", async () => {
  const error = await stepError(app({}), "betterAuth({ major: 1 });");
  assert.match(error, /betterAuth\(\): unknown option 'major'/);
});
