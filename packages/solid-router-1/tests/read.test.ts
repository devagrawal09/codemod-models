import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { declaring, failures, read, ROUTER } from "./harness.ts";

describe("routers", () => {
  test("a <Router> gives its root and its <Route> children", async () => {
    const out = await read(`const [r] = solidRouter().findRouters(root); return [r.api, r.rootNode.text(), r.routeElementNodes.length];`, {
      ...ROUTER,
      "a.tsx": `import { Router, Route } from "@solidjs/router";\nconst x = <Router root={App}><Route path="/" component={Home} /><Route path="/a" component={A} /></Router>;`,
    });
    assert.deepEqual(out["a.tsx"], ["Router", "App", 2]);
  });

  test("createRouter (the integration factory) is not a router", async () => {
    const out = await read(`return solidRouter().findRouters(root).length;`, {
      ...ROUTER,
      "a.tsx": `import { createRouter } from "@solidjs/router";\nconst R = createRouter({ get: () => "/", set: () => {} });`,
    });
    assert.equal(out["a.tsx"], 0);
  });
});

describe("routes", () => {
  test("<Route> elements give path, component and nesting", async () => {
    const out = await read(`const m = solidRouter(); return m.findRoutes(root).map((r) => m.fullPathsOf(r));`, {
      ...ROUTER,
      "a.tsx": `import { Router, Route } from "@solidjs/router";
const x = <Router><Route path="/users" component={Users}><Route path="/:id" component={User} /><Route path={["/", "/list"]} component={List} /></Route></Router>;`,
    });
    assert.deepEqual(out["a.tsx"], [["/users"], ["/users/:id"], ["/users", "/users/list"]]);
  });
});

describe("links, navigation and data", () => {
  test("links are <A>s, not plain <a>s", async () => {
    const out = await read(`return solidRouter().findLinks(root).map((l) => [l.api, l.hrefNode.text()]);`, {
      ...ROUTER,
      "a.tsx": `import { A } from "@solidjs/router";\nconst x = <nav><A href="/a">a</A><a href="/b">b</a></nav>;`,
    });
    assert.deepEqual(out["a.tsx"], [["A", '"/a"']]);
  });

  test("navigations are calls of useNavigate()'s function and <Navigate>s", async () => {
    const out = await read(`return solidRouter().findNavigations(root).map((n) => [n.kind, n.toNode.text()]);`, {
      ...ROUTER,
      "a.tsx": `import { useNavigate, Navigate } from "@solidjs/router";
function A() { const navigate = useNavigate(); navigate("/home", { replace: true }); return <Navigate href="/login" />; }`,
    });
    assert.deepEqual(out["a.tsx"], [["call", '"/home"'], ["element", '"/login"']]);
  });

  test("queries give their key, through cache too", async () => {
    const out = await read(`return solidRouter().findQueries(root).map((q) => [q.api, q.key]);`, {
      ...ROUTER,
      "a.tsx": `import { cache, query } from "@solidjs/router";\nconst a = cache(getA, "a");\nconst b = query(getB, "b");`,
    });
    assert.deepEqual(out["a.tsx"], [["cache", "a"], ["query", "b"]]);
  });
});

describe("versions", () => {
  for (const range of ["^0.15.3", "^1.0.3"]) {
    test(`@solidjs/router ${range} is read`, async () => {
      const out = await read(`return solidRouter().supports(root);`, { ...declaring(range), "a.tsx": `export {};` });
      assert.equal(out["a.tsx"], true);
    });
  }

  test("a router before 0.10 (the <Routes> API) fails and names the checkVersion option", async () => {
    const errors = await failures(`return solidRouter().findRoutes(root);`, { ...declaring("^0.8.0"), "a.tsx": `export {};` });
    assert.match(errors[0] ?? "", /solidRouter\(\{ checkVersion: false \}\)/);
  });

  test("a file on another major fails, naming the file and its declared range", async () => {
    const errors = await failures(`return solidRouter().findRoutes(root);`, { ...declaring("^2.0.1"), "a.tsx": `export {};` });
    assert.match(errors[0] ?? "", /a\.tsx: @solidjs\/router \^2\.0\.1 .* is not 0\.10 to 1\.x/);
  });
});
