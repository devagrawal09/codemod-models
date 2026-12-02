// Which app a file is in, and which Next.js major it runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, errorOf, inStep } from "./harness.ts";

const page = { "app/page.tsx": "export default function Page() { return null }" };

test("the major comes from the installed version in the lockfile", async () => {
  const target = {
    ...app(page, "^15.0.0 || ^16.0.0"),
    "package-lock.json": JSON.stringify({ lockfileVersion: 3, packages: { "": {}, "node_modules/next": { version: "15.5.29" } } }),
  };
  assert.equal(await inStep(() => next().appOf("app/page.tsx").major, target), 15);
});

test("without a lockfile, the major is the lowest the range allows", async () => {
  assert.equal(await inStep(() => next().appOf("app/page.tsx").major, app(page, "^16.1.0")), 16);
});

test("a major the model doesn't know throws, naming the version option", async () => {
  assert.match(await errorOf(() => next().appOf("app/page.tsx"), app(page, "^14.2.0")), /Next\.js 14 is not covered.*next\(\{ version \}\)/);
});

test("next({ version }) forces the major", async () => {
  assert.equal(await inStep(() => next({ version: 15 }).appOf("app/page.tsx").major, app(page, "^14.2.0")), 15);
});

test("next() rejects options it doesn't take", async () => {
  assert.match(await errorOf(() => next({ verison: 16 } as any), app(page)), /unknown option verison/);
});

test("a file belongs to the nearest package that declares next", async () => {
  const target = {
    "package.json": JSON.stringify({ name: "root", private: true, workspaces: ["apps/*"] }),
    "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { next: "^16.0.0" } }),
    "apps/web/src/app/page.tsx": "export default function Page() {}",
  };
  assert.deepEqual(await inStep(() => {
    const { dir, appDir } = next().appOf("apps/web/src/app/page.tsx");
    return { dir, appDir };
  }, target), { dir: "apps/web", appDir: "apps/web/src/app" });
});

test("a file outside every Next.js package throws", async () => {
  assert.match(await errorOf(() => next().appOf("scripts/x.ts"), { "package.json": "{}", "scripts/x.ts": "" }), /no package\.json at or above it declares next/);
});

test("pageExtensions come from next.config", async () => {
  const target = app({ ...page, "next.config.mjs": `export default { pageExtensions: ["page.tsx", "api.ts"] };` });
  assert.deepEqual(await inStep(() => next().appOf("app/page.tsx").pageExtensions, target), ["page.tsx", "api.ts"]);
});
