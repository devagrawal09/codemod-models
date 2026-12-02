import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { declaring, failures, read, ROUTER } from "./harness.ts";

const fullPaths = `const m = solidRouter(); return m.findRoutes(root).map((r) => m.fullPathsOf(r));`;

describe("routers", () => {
  test("a createRouter gives its routes array", async () => {
    const out = await read(`const [r] = solidRouter().findRouters(root); return [r.api, r.routesNode.kind()];`, {
      ...ROUTER,
      "a.tsx": `import { createRouter } from "@solidjs/router";\nconst routes = [{ path: "/", component: Home }];\nexport const Router = createRouter({ routes });`,
    });
    assert.deepEqual(out["a.tsx"], ["createRouter", "array"]);
  });
});

describe("routes", () => {
  test("config objects are routes, children included", async () => {
    const out = await read(`return solidRouter().findRoutes(root).map((r) => [r.paths, r.componentNode?.text() ?? null]);`, {
      ...ROUTER,
      "a.tsx": `import { createRouter } from "@solidjs/router";
export const Router = createRouter({ routes: [{ path: "/users", component: Users, children: [{ path: "/:id", component: User }] }] });`,
    });
    assert.deepEqual(out["a.tsx"], [[["/users"], "Users"], [["/:id"], "User"]]);
  });

  test("routes declared in one file and passed to createRouter in another are found", async () => {
    const out = await read(fullPaths, {
      ...ROUTER,
      "routes.tsx": `export const routes = [{ path: "/a", component: A, children: [{ path: "/b", component: B }] }];`,
      "router.tsx": `import { createRouter } from "@solidjs/router";\nimport { routes } from "./routes";\nexport const Router = createRouter({ routes });`,
    });
    assert.deepEqual(out["routes.tsx"], [["/a"], ["/a/b"]]);
  });

  test("defineRoute and defineRoutes wrap routes", async () => {
    const out = await read(fullPaths, {
      ...ROUTER,
      "a.tsx": `import { defineRoute, defineRoutes } from "@solidjs/router";
export const routes = defineRoutes([defineRoute({ path: "/docs", component: Docs, children: [{ path: "/:slug", component: Doc }] })]);`,
    });
    assert.deepEqual(out["a.tsx"], [["/docs"], ["/docs/:slug"]]);
  });

  test("a path that isn't a string literal has no full path", async () => {
    const out = await read(fullPaths, {
      ...ROUTER,
      "a.tsx": `import { createRouter } from "@solidjs/router";\nexport const Router = createRouter({ routes: [{ path: BASE, component: A }] });`,
    });
    assert.deepEqual(out["a.tsx"], [null]);
  });
});

describe("links and params", () => {
  test("links are <a href>s", async () => {
    const out = await read(`return solidRouter().findLinks(root).map((l) => l.hrefNode.text());`, {
      ...ROUTER,
      "a.tsx": `const x = <nav><a href="/b">b</a><a>no href</a></nav>;`,
    });
    assert.deepEqual(out["a.tsx"], ['"/b"']);
  });

  test("param reads come from useParams() results, members and destructuring", async () => {
    const out = await read(`return solidRouter().findParamReads(root).map((p) => p.name);`, {
      ...ROUTER,
      "a.tsx": `import { useParams } from "@solidjs/router";
function A() { const params = useParams(); return params.id + params["slug"]; }
function B() { const { tab } = useParams(); return useParams().page; }`,
    });
    assert.deepEqual(out["a.tsx"], ["id", "slug", "tab", "page"]);
  });
});

describe("versions", () => {
  test("@solidjs/router ^2.0.1 is read", async () => {
    const out = await read(`return solidRouter().supports(root);`, { ...declaring("^2.0.1"), "a.tsx": `export {};` });
    assert.equal(out["a.tsx"], true);
  });

  test("a file on another major fails, naming the file, its declared range and the checkVersion option", async () => {
    const errors = await failures(`return solidRouter().findRoutes(root);`, { ...declaring("^0.15.3"), "a.tsx": `export {};` });
    assert.match(errors[0] ?? "", /a\.tsx: @solidjs\/router \^0\.15\.3 .* is not 2\.x.*checkVersion: false/);
  });
});
