import assert from "node:assert/strict";
import { test } from "node:test";
import { dataRouter, declarative } from "./fixtures.ts";
import { error, query } from "./helpers.ts";

test("route objects nest through children, including arrays from other files, and take lazy() modules", async () => {
  assert.deepEqual(await query(dataRouter, "src/main.tsx", `return rr.routes(root).map((r) => r.fullPath + (r.file ? " " + r.file : ""));`), [
    "/",
    "/users/:id",
    "/",
    "/admin",
    "/admin/audit",
    "/reports src/reports.tsx",
  ]);
});

test("<Route> elements inside <Routes> nest by JSX children", async () => {
  assert.deepEqual(await query(declarative, "src/app.tsx", `return rr.routes(root).map((r) => r.fullPath);`), ["/", "/teams/:teamId", "/about"]);
});

test("a data route's loader and component come from its object and the element it renders", async () => {
  const fields = `const r = rr.routes(root).find((r) => r.params.length);
    return [r.loaderNode.kind(), r.componentNode.field("name").text()];`;
  assert.deepEqual(await query(dataRouter, "src/main.tsx", fields), ["arrow_function", "User"]);
});

test("routeForUrl picks the best-ranked match: static over dynamic", async () => {
  const app = { ...dataRouter, "src/admin.tsx": `export const routes = [{ path: "audit", element: null }, { path: ":section", element: null }];\n` };
  assert.equal(await query(app, "src/main.tsx", `return rr.routeForUrl(root, "/admin/audit").path;`), "audit");
});

test("a route path that isn't a string literal is reported as skipped, not guessed", async () => {
  const app = { ...dataRouter, "src/admin.tsx": `const p = "audit";\nexport const routes = [{ path: p, element: null }];\n` };
  assert.deepEqual(await query(app, "src/main.tsx", `return rr.appOf(root).skipped.map((s) => s.reason);`), ["src/admin.tsx:2: path is not a string literal"]);
});

test.describe("versions", () => {
  const detect = `return rr.versionOf(root);`;

  test("react-router-dom ^6.22.0 decides React Router 6", async () => {
    const app = { "package.json": JSON.stringify({ dependencies: { "react-router-dom": "^6.22.0" } }), "src/a.ts": "" };
    assert.deepEqual(await query(app, "src/a.ts", detect), { package: "react-router-dom", installed: "6.22.0", dir: "." });
  });

  test("a file whose package declares another major throws, naming the file, the declared range and checkVersion", async () => {
    const old = { "package.json": JSON.stringify({ dependencies: { "react-router-dom": "^5.3.0" } }), "src/a.ts": "" };
    assert.match(await error(old, "src/a.ts", detect), /src\/a\.ts: package\.json declares react-router-dom \^5\.3\.0, not React Router 6; pass reactRouter\(\{ checkVersion: false \}\)/);
  });
});
