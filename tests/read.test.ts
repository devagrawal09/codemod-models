import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { failures, read, ROUTER_1, ROUTER_2 } from "./harness.ts";

const routes = `return solidRouter().findRoutes(root).map((r) => [r.form, r.paths, r.componentNode?.text() ?? null]);`;
const fullPaths = `const m = solidRouter(); return m.findRoutes(root).map((r) => m.fullPathsOf(r));`;

describe("routers", () => {
  test("a 1.x <Router> gives its root and its <Route> children", async () => {
    const out = await read(`const [r] = solidRouter().findRouters(root); return [r.api, r.rootNode.text(), r.routeElementNodes.length];`, {
      ...ROUTER_1,
      "a.tsx": `import { Router, Route } from "@solidjs/router";\nconst x = <Router root={App}><Route path="/" component={Home} /><Route path="/a" component={A} /></Router>;`,
    });
    assert.deepEqual(out["a.tsx"], ["Router", "App", 2]);
  });

  test("a 2.x createRouter gives its routes array", async () => {
    const out = await read(`const [r] = solidRouter().findRouters(root); return [r.api, r.routesNode.kind()];`, {
      ...ROUTER_2,
      "a.tsx": `import { createRouter } from "@solidjs/router";\nconst routes = [{ path: "/", component: Home }];\nexport const Router = createRouter({ routes });`,
    });
    assert.deepEqual(out["a.tsx"], ["createRouter", "array"]);
  });

  test("1.x's createRouter (the integration factory) is not a 2.x router", async () => {
    const out = await read(`return solidRouter().findRouters(root).length;`, {
      ...ROUTER_1,
      "a.tsx": `import { createRouter } from "@solidjs/router";\nconst R = createRouter({ get: () => "/", set: () => {} });`,
    });
    assert.equal(out["a.tsx"], 0);
  });
});

describe("routes", () => {
  test("1.x <Route> elements give path, component and nesting", async () => {
    const out = await read(fullPaths, {
      ...ROUTER_1,
      "a.tsx": `import { Router, Route } from "@solidjs/router";
const x = <Router><Route path="/users" component={Users}><Route path="/:id" component={User} /><Route path={["/", "/list"]} component={List} /></Route></Router>;`,
    });
    assert.deepEqual(out["a.tsx"], [["/users"], ["/users/:id"], ["/users", "/users/list"]]);
  });

  test("2.x config objects are routes, children included", async () => {
    const out = await read(routes, {
      ...ROUTER_2,
      "a.tsx": `import { createRouter } from "@solidjs/router";
export const Router = createRouter({ routes: [{ path: "/users", component: Users, children: [{ path: "/:id", component: User }] }] });`,
    });
    assert.deepEqual(out["a.tsx"], [["object", ["/users"], "Users"], ["object", ["/:id"], "User"]]);
  });

  test("routes declared in one file and passed to createRouter in another are found", async () => {
    const out = await read(fullPaths, {
      ...ROUTER_2,
      "routes.tsx": `export const routes = [{ path: "/a", component: A, children: [{ path: "/b", component: B }] }];`,
      "router.tsx": `import { createRouter } from "@solidjs/router";\nimport { routes } from "./routes";\nexport const Router = createRouter({ routes });`,
    });
    assert.deepEqual(out["routes.tsx"], [["/a"], ["/a/b"]]);
  });

  test("defineRoute and defineRoutes wrap routes", async () => {
    const out = await read(fullPaths, {
      ...ROUTER_2,
      "a.tsx": `import { defineRoute, defineRoutes } from "@solidjs/router";
export const routes = defineRoutes([defineRoute({ path: "/docs", component: Docs, children: [{ path: "/:slug", component: Doc }] })]);`,
    });
    assert.deepEqual(out["a.tsx"], [["/docs"], ["/docs/:slug"]]);
  });

  test("a path that isn't a string literal has no full path", async () => {
    const out = await read(fullPaths, {
      ...ROUTER_2,
      "a.tsx": `import { createRouter } from "@solidjs/router";\nexport const Router = createRouter({ routes: [{ path: BASE, component: A }] });`,
    });
    assert.deepEqual(out["a.tsx"], [null]);
  });
});

describe("links, navigation and params", () => {
  test("1.x links are <A>s; 2.x links are <a href>s", async () => {
    const body = `return solidRouter().findLinks(root).map((l) => [l.api, l.hrefNode.text()]);`;
    const one = await read(body, { ...ROUTER_1, "a.tsx": `import { A } from "@solidjs/router";\nconst x = <nav><A href="/a">a</A><a href="/b">b</a></nav>;` });
    const two = await read(body, { ...ROUTER_2, "a.tsx": `const x = <nav><a href="/b">b</a><a>no href</a></nav>;` });
    assert.deepEqual([one["a.tsx"], two["a.tsx"]], [[["A", '"/a"']], [["a", '"/b"']]]);
  });

  test("navigations are calls of useNavigate()'s function and 1.x <Navigate>s", async () => {
    const out = await read(`return solidRouter().findNavigations(root).map((n) => [n.kind, n.toNode.text()]);`, {
      ...ROUTER_1,
      "a.tsx": `import { useNavigate, Navigate } from "@solidjs/router";
function A() { const navigate = useNavigate(); navigate("/home", { replace: true }); return <Navigate href="/login" />; }`,
    });
    assert.deepEqual(out["a.tsx"], [["call", '"/home"'], ["element", '"/login"']]);
  });

  test("param reads come from useParams() results, members and destructuring", async () => {
    const out = await read(`return solidRouter().findParamReads(root).map((p) => p.name);`, {
      ...ROUTER_2,
      "a.tsx": `import { useParams } from "@solidjs/router";
function A() { const params = useParams(); return params.id + params["slug"]; }
function B() { const { tab } = useParams(); return useParams().page; }`,
    });
    assert.deepEqual(out["a.tsx"], ["id", "slug", "tab", "page"]);
  });

  test("queries give their key, through 1.x's cache too", async () => {
    const out = await read(`return solidRouter().findQueries(root).map((q) => [q.api, q.key]);`, {
      ...ROUTER_1,
      "a.tsx": `import { cache, query } from "@solidjs/router";\nconst a = cache(getA, "a");\nconst b = query(getB, "b");`,
    });
    assert.deepEqual(out["a.tsx"], [["cache", "a"], ["query", "b"]]);
  });
});

describe("versions", () => {
  const cases: [string, string, number][] = [
    ["0.15 (the component API)", "^0.15.3", 1],
    ["1.x", "^1.0.3", 1],
    ["2.x", "^2.0.1", 2],
  ];
  for (const [name, range, major] of cases) {
    test(`@solidjs/router ${name} reads as API ${major}`, async () => {
      const out = await read(`return solidRouter().majorOf(root);`, {
        "package.json": JSON.stringify({ dependencies: { "@solidjs/router": range } }),
        "a.tsx": `export {};`,
      });
      assert.equal(out["a.tsx"], major);
    });
  }

  test("a router before 0.10 (the <Routes> API) fails and names the version option", async () => {
    const errors = await failures(`return solidRouter().majorOf(root);`, {
      "package.json": JSON.stringify({ dependencies: { "@solidjs/router": "^0.8.0" } }),
      "a.tsx": `export {};`,
    });
    assert.match(errors[0] ?? "", /solidRouter\(\{ version \}\)/);
  });
});
