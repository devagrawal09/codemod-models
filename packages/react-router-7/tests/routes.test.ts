import assert from "node:assert/strict";
import { test } from "node:test";
import { framework } from "./fixtures.ts";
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

test("flatRoutes() in routes.ts reads file routes", async () => {
  const app = {
    "package.json": RR7,
    "app/root.tsx": "export default () => null;\n",
    "app/routes.ts": `import { flatRoutes } from "@react-router/fs-routes";\nexport default flatRoutes() satisfies RouteConfig;\n`,
    "app/routes/blog.$slug.tsx": "export default () => null;\n",
  };
  assert.deepEqual(await query(app, "app/root.tsx", `return rr.routes(root).map((r) => r.fullPath);`), ["/", "/blog/:slug"]);
});

test("a framework route's loader and component come from its module", async () => {
  const fields = `const r = rr.routes(root).find((r) => r.params.length);
    return [r.loaderNode.kind(), r.componentNode.field("name").text()];`;
  assert.deepEqual(await query(framework, "app/root.tsx", fields), ["function_declaration", "User"]);
});

test("routeOf finds the route a loader's code belongs to", async () => {
  assert.equal(await query(framework, "app/routes/user.tsx", `return rr.routeOf(root.find({ rule: { pattern: "params.id" } })).id;`), "routes/user");
});

test.describe("versions", () => {
  const detect = `return rr.versionOf(root);`;

  test("react-router ^7.1.0 decides React Router 7", async () => {
    const app = { "package.json": JSON.stringify({ dependencies: { "react-router": "^7.1.0" } }), "src/a.ts": "" };
    assert.deepEqual(await query(app, "src/a.ts", detect), { package: "react-router", installed: "7.1.0", dir: "." });
  });

  test("the nearest package.json that declares React Router wins", async () => {
    const monorepo = {
      "package.json": JSON.stringify({ workspaces: ["apps/*"], dependencies: { "react-router": "^7.0.0" } }),
      "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { "react-router": "^7.6.0" } }),
      "apps/web/src/a.ts": "",
    };
    assert.equal((await query(monorepo, "apps/web/src/a.ts", detect)).dir, "apps/web");
  });

  test("a file whose package declares another major throws, naming the file, the declared range and checkVersion", async () => {
    const other = { "package.json": JSON.stringify({ dependencies: { "react-router": "^6.28.0" } }), "src/a.ts": "" };
    assert.match(await error(other, "src/a.ts", detect), /src\/a\.ts: package\.json declares react-router \^6\.28\.0, not React Router 7; pass reactRouter\(\{ checkVersion: false \}\)/);
  });

  test("an unknown option throws, the old version option included", async () => {
    assert.match(await error(framework, "app/root.tsx", "return null;", { version: 7 }), /unknown option version/);
  });
});
