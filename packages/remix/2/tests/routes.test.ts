import assert from "node:assert/strict";
import { test } from "node:test";
import { fileRoutes } from "./fixtures.ts";
import { error, query } from "./helpers.ts";

test("file route names nest by dots, with params, pathless layouts, splats and escapes", async () => {
  assert.deepEqual(await query(fileRoutes, "app/root.tsx", `return rr.routes(root).map((r) => r.id + " " + r.fullPath + " < " + r.parentId);`), [
    "root / < null",
    "routes/_auth / < root",
    "routes/_index / < root",
    "routes/sitemap[.]xml /sitemap.xml < root",
    "routes/users /users < root",
    "routes/_auth.login /login < routes/_auth",
    "routes/files.$ /files/* < root",
    "routes/users.$id /users/:id < routes/users",
    "routes/users.$id.edit /users/:id/edit < routes/users.$id",
  ]);
});

test.describe("versions", () => {
  const detect = `return rr.versionOf(root);`;

  test("@remix-run/react ^2.9.0 decides Remix 2", async () => {
    const app = { "package.json": JSON.stringify({ dependencies: { "@remix-run/react": "^2.9.0" } }), "src/a.ts": "" };
    assert.deepEqual(await query(app, "src/a.ts", detect), { package: "@remix-run/react", installed: "2.9.0", dir: "." });
  });

  test("a file whose package declares another major throws, naming the file, the declared range and checkVersion", async () => {
    const old = { "package.json": JSON.stringify({ dependencies: { "@remix-run/react": "^1.19.0" } }), "src/a.ts": "" };
    assert.match(await error(old, "src/a.ts", detect), /src\/a\.ts: package\.json declares @remix-run\/react \^1\.19\.0, not Remix 2; pass remix\(\{ checkVersion: false \}\)/);
  });
});
