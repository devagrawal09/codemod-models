import assert from "node:assert/strict";
import { test } from "node:test";
import { dataRouter, declarative, fileRoutes, framework } from "./fixtures.ts";
import { error, query, RR7 } from "./helpers.ts";

const table = `return rr.routes(root).map((r) => r.id + " " + r.fullPath + " < " + r.parentId);`;

test("routes.ts routes nest under the root route, with index, layout and prefix() paths joined", async () => {
  assert.deepEqual(await query(framework, "app/root.tsx", table), [
    "root / < null",
    "routes/home / < root",
    "routes/users /users < root",
    "routes/user /users/:id < routes/users",
    "routes/auth / < root",
    "routes/login /login < routes/auth",
    "routes/stats /admin/stats < root",
  ]);
});

test("file route names nest by dots, with params, pathless layouts, splats and escapes", async () => {
  assert.deepEqual(await query(fileRoutes, "app/root.tsx", table), [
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

test("flatRoutes() in routes.ts reads file routes", async () => {
  const app = {
    "package.json": RR7,
    "app/root.tsx": "export default () => null;\n",
    "app/routes.ts": `import { flatRoutes } from "@react-router/fs-routes";\nexport default flatRoutes() satisfies RouteConfig;\n`,
    "app/routes/blog.$slug.tsx": "export default () => null;\n",
  };
  assert.deepEqual(await query(app, "app/root.tsx", `return rr.routes(root).map((r) => r.fullPath);`), ["/", "/blog/:slug"]);
});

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

test("a route's loader, action and component come from its module, object or element", async () => {
  const fields = `const r = rr.routes(root).find((r) => r.params.length);
    return [r.loaderNode.kind(), r.componentNode.field("name").text()];`;
  assert.deepEqual(
    await Promise.all([query(framework, "app/root.tsx", fields), query(dataRouter, "src/main.tsx", fields)]),
    [
      ["function_declaration", "User"],
      ["arrow_function", "User"],
    ],
  );
});

test("routeOf finds the route a loader's code belongs to", async () => {
  assert.equal(await query(framework, "app/routes/user.tsx", `return rr.routeOf(root.find({ rule: { pattern: "params.id" } })).id;`), "routes/user");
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
  const detect = `return rr.versionOf(root).version;`;
  for (const [deps, expected] of [
    [{ "react-router": "^7.1.0" }, 7],
    [{ "react-router-dom": "^6.22.0" }, 6],
    [{ "@remix-run/react": "^2.9.0" }, "remix-2"],
  ] as const) {
    test(`${Object.keys(deps)[0]} ${Object.values(deps)[0]} is ${expected}`, async () => {
      assert.equal(await query({ "package.json": JSON.stringify({ dependencies: deps }), "src/a.ts": "" }, "src/a.ts", detect), expected);
    });
  }

  test("the nearest package.json that declares React Router wins", async () => {
    const monorepo = {
      "package.json": JSON.stringify({ workspaces: ["apps/*"], dependencies: { "react-router-dom": "^6.0.0" } }),
      "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { "react-router": "^7.0.0" } }),
      "apps/web/src/a.ts": "",
    };
    assert.equal(await query(monorepo, "apps/web/src/a.ts", detect), 7);
  });

  test("a major outside 6, 7 and Remix 2 throws, naming the manifest and the version option", async () => {
    const old = { "package.json": JSON.stringify({ dependencies: { "react-router-dom": "^5.3.0" } }), "src/a.ts": "" };
    assert.match(await error(old, "src/a.ts", detect), /package\.json declares react-router-dom \^5\.3\.0.*reactRouter\(\{ version \}\)/);
  });

  test("an unknown option throws", async () => {
    assert.match(await error(framework, "app/root.tsx", "return null;", { versio: 7 }), /unknown option versio/);
  });
});
