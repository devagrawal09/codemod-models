import assert from "node:assert/strict";
import { test } from "node:test";
import { app } from "./fixtures.ts";
import { query } from "./helpers.ts";

test("links: <Link>, <NavLink> with a template, a namespace <RR.Link to={{ pathname }}>, <Redirect>, history.push; not <a>", async () => {
  const body = `return rr.links(root).map((l) => [l.via, l.to, l.routeIds.length]);`;
  assert.deepEqual(await query(app, "src/App.tsx", body), [
    ["Redirect", "/about", 1],
    ["Link", "/about", 1],
    ["NavLink", "/users/${id}", 2],
    ["Link", "/team/core", 1],
    ["history.push", "/users/7/edit", 1],
  ]);
});

test("linksTo: the links whose URL renders a route", async () => {
  const body = `const about = rr.routes(root).find((r) => r.path === "/about");
    return rr.linksTo(about).map((l) => l.via + " " + l.node.getRoot().relativeFilename());`;
  assert.deepEqual(await query(app, "src/App.tsx", body), ["Redirect src/App.tsx", "Link src/nav.tsx"]);
});

test("useHistory: the binding, each read, its method and whether it runs in an event handler", async () => {
  const body = `const [h] = rr.findHistory(root);
    return [h.nameNode.text(), h.declaration, h.typed, h.uses.map((u) => [u.method, u.args.length, u.inEventHandler, u.inScope])];`;
  assert.deepEqual(await query(app, "src/users.tsx", body), ["history", "const", false, [["listen", 1, false, true], ["push", 1, true, true]]]);
});

test("findApiUses: references to React Router exports, imports left out", async () => {
  assert.deepEqual(await query(app, "src/users.tsx", `return rr.findApiUses(root).map((u) => u.api.name);`), ["useRouteMatch", "useHistory", "Switch", "Route", "Route", "Switch"]);
});

test("findImports and findOpaqueBindings", async () => {
  assert.deepEqual(await query(app, "src/App.tsx", `return rr.findImports(root).map((i) => i.name + ":" + i.local);`), ["BrowserRouter:BrowserRouter", "Switch:S", "Route:Route", "Redirect:Redirect"]);
  assert.deepEqual(await query(app, "src/nav.tsx", `return rr.findOpaqueBindings(root).map((b) => b.kind);`), ["namespace"]);
});
