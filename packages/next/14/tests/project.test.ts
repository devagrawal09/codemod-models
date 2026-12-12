// Which app a file is in, and which Next.js major it runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, errorOf, inStep } from "./harness.ts";

const page = { "app/page.tsx": "export default function Page() { return null }" };

test("the major comes from the installed version in the lockfile", async () => {
  const target = {
    ...app(page, "^13.0.0 || ^14.0.0"),
    "package-lock.json": JSON.stringify({
      lockfileVersion: 3,
      packages: { "": { name: "web", dependencies: { next: "^13.0.0 || ^14.0.0" } }, "node_modules/next": { version: "14.2.35" } },
    }),
  };
  assert.equal(await inStep(() => next().appOf("app/page.tsx").major, target), 14);
});

test("a file outside every Next.js package throws", async () => {
  assert.match(await errorOf(() => next().appOf("scripts/x.ts"), { "package.json": "{}", "scripts/x.ts": "" }), /no package\.json at or above it declares next/);
});

test("a file on another major throws, naming the file, the declared range and checkVersion", async () => {
  assert.match(await errorOf(() => next().appOf("app/page.tsx"), app(page, "^15.0.0")), /app\/page\.tsx: package\.json declares next \^15\.0\.0 .*next\(\{ checkVersion: false \}\)/);
});

test("pageExtensions come from next.config", async () => {
  const target = app({ ...page, "next.config.mjs": `export default { pageExtensions: ["page.tsx", "api.ts"] };` });
  assert.deepEqual(await inStep(() => next().appOf("app/page.tsx").pageExtensions, target), ["page.tsx", "api.ts"]);
});
