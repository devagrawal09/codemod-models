import assert from "node:assert/strict";
import { test } from "node:test";
import { app } from "./fixtures.ts";
import { error, query } from "./helpers.ts";

test("<Route>s across the app: path, exact, how each renders, and the <Switch> it sits in", async () => {
  const rows = await query(app, "src/App.tsx", `return rr.routes(root).map((r) => [r.file, r.path, r.exact, r.render, !!r.switchId, r.dynamicPath]);`);
  assert.deepEqual(rows, [
    ["src/App.tsx", "/", true, "component", true, false],
    ["src/App.tsx", "/about", false, "component", true, false],
    ["src/App.tsx", "/users", false, "children", true, false],
    ["src/App.tsx", "/team/:teamId", false, "render", true, false],
    ["src/App.tsx", "/legal", false, "component", true, false],
    ["src/App.tsx", null, false, "children-function", true, false],
    ["src/users.tsx", "/users/:id", true, "children", true, false],
    ["src/users.tsx", null, false, "none", true, true],
  ]);
});

test("a <Switch> lists its routes and redirects in order, through an aliased import", async () => {
  const body = `const sw = rr.findSwitches(root)[0];
    return sw.entries.map((e) => e.kind + " " + (e.kind === "route" ? e.path : e.from + "->" + e.to));`;
  assert.deepEqual(await query(app, "src/App.tsx", body), [
    "route /",
    "route /about",
    "route /users",
    "route /team/:teamId",
    "redirect /old->/about",
    "route /legal",
    "route null",
  ]);
});

test("a path that isn't a string literal is reported as skipped, not guessed", async () => {
  assert.deepEqual(await query(app, "src/App.tsx", `return rr.appOf(root).skipped.map((s) => s.reason);`), ["src/users.tsx:10: path is not a string literal"]);
});

test("componentOf tells a local component that takes props from one that doesn't, and from an import", async () => {
  const body = `return rr.findRoutes(root).filter((r) => r.componentNode).map((r) => { const c = rr.componentOf(r); return [c.name, c.source, c.paramCount, c.takesRouteProps]; });`;
  assert.deepEqual(await query(app, "src/App.tsx", body), [
    ["Home", "local", 0, false],
    ["About", "local", 1, true],
    ["Home", "local", 0, false],
  ]);
  const imported = { ...app, "src/App.tsx": `import { Switch, Route } from "react-router-dom";\nimport Screen from "./Screen";\nexport const A = () => <Switch><Route path="/" component={Screen} /></Switch>;\n` };
  assert.deepEqual(await query(imported, "src/App.tsx", `const c = rr.componentOf(rr.findRoutes(root)[0]); return [c.source, c.takesRouteProps];`), ["import", null]);
});

test("routesForUrl follows <Switch>'s first match and v5 prefix matching", async () => {
  const at = (url: string) => query(app, "src/App.tsx", `return rr.routesForUrl(root, ${JSON.stringify(url)}).map((r) => r.path);`);
  assert.deepEqual(await at("/"), ["/"]);
  assert.deepEqual(await at("/about/team"), ["/about"]);
  assert.deepEqual(await at("/users/7"), ["/users", "/users/:id"]);
  assert.deepEqual(await at("/old"), []);
  assert.deepEqual(await at("/nowhere"), [null]);
});

test("a shadowed <Switch> isn't React Router's", async () => {
  const shadowed = { "package.json": app["package.json"], "src/a.tsx": `import { Switch, Route } from "react-router-dom";\nexport function App(Switch) { return <Switch><Route path="/" /></Switch>; }\n` };
  assert.deepEqual(await query(shadowed, "src/a.tsx", `return [rr.findSwitches(root).length, rr.findRoutes(root).map((r) => r.switchId)];`), [0, [null]]);
});

test.describe("versions", () => {
  const detect = `return rr.versionOf(root);`;

  test("react-router-dom ^5.3.4 decides React Router 5", async () => {
    assert.deepEqual(await query(app, "src/App.tsx", detect), { package: "react-router-dom", installed: "5.3.4", dir: "." });
  });

  test("a file whose package declares another major throws, naming the file, the range and checkVersion", async () => {
    const v6 = { "package.json": JSON.stringify({ dependencies: { "react-router-dom": "^6.22.0" } }), "src/a.ts": "" };
    assert.match(await error(v6, "src/a.ts", detect), /src\/a\.ts: package\.json declares react-router-dom \^6\.22\.0, not React Router 5; pass reactRouter\(\{ checkVersion: false \}\)/);
  });
});
