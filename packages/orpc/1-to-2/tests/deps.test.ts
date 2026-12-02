import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep } from "./helpers.ts";

const manifest = (deps: Record<string, string>) => JSON.stringify({ name: "app", dependencies: deps }, null, 2) + "\n";
const run = async (deps: Record<string, string>, needed = "[]") => {
  const r = await inStep({ "package.json": manifest(deps), "src/a.ts": "" }, `return m.migrateDependencies(undefined, ${needed});`);
  const after = r.changes["package.json"];
  return { deps: after ? (JSON.parse(after) as { dependencies: Record<string, string> }).dependencies : null, manual: r.step("migrate").result as string[] };
};

test("every @orpc package moves to oRPC 2", async () => {
  const { deps } = await run({ "@orpc/server": "^1.17.3", "@orpc/client": "^1.17.3", react: "^19.0.0" });
  assert.deepEqual(deps, { "@orpc/server": "^2.0.0-beta.54", "@orpc/client": "^2.0.0-beta.54", react: "^19.0.0" });
});

test("a renamed package is replaced by its oRPC 2 package", async () => {
  const { deps } = await run({ "@orpc/react-query": "^1.17.3", "@orpc/openapi-client": "^1.17.3" });
  assert.deepEqual(Object.keys(deps!).sort(), ["@orpc/openapi", "@orpc/tanstack-query"]);
  assert.equal(deps!["@orpc/tanstack-query"], "^2.0.0-beta.54");
});

test("packages the migrated code imports are added", async () => {
  const { deps } = await run({ "@orpc/server": "^1.17.3" }, `[{ file: "src/a.ts", packages: ["@orpc/openapi"] }]`);
  assert.equal(deps!["@orpc/openapi"], "^2.0.0-beta.54");
});

test("a needed package that a renamed one became isn't added twice", async () => {
  const { deps } = await run({ "@orpc/openapi-client": "^1.17.3" }, `[{ file: "src/a.ts", packages: ["@orpc/openapi"] }]`);
  assert.deepEqual(deps, { "@orpc/openapi": "^2.0.0-beta.54" });
});

test("@orpc/react is reported and left", async () => {
  const { deps, manual } = await run({ "@orpc/react": "^1.17.3" });
  assert.equal(deps, null);
  assert.match(manual[0]!, /@orpc\/react has no oRPC 2 package/);
});

test("Zod 3 next to @orpc/zod is reported", async () => {
  const { manual } = await run({ "@orpc/zod": "^1.17.3", zod: "^3.24.0" });
  assert.match(manual[0]!, /@orpc\/zod reads Zod 4 in oRPC 2; this package declares zod \^3\.24\.0/);
});
