import assert from "node:assert/strict";
import { test } from "node:test";
import { app } from "./fixtures.ts";
import { edit, query } from "./helpers.ts";

test("renameRoutePath changes the path and every link that names the route, in other files too", async () => {
  const changes = await edit(app, "src/App.tsx", `return rr.renameRoutePath(rr.routes(root).find((r) => r.path === "/about"), "/company");`);
  assert.match(changes["src/App.tsx"]!, /<Route path="\/company" component=\{About\} \/>/);
  assert.match(changes["src/App.tsx"]!, /<Redirect exact from="\/old" to="\/company" \/>/);
  assert.match(changes["src/nav.tsx"]!, /<Link to="\/company">About<\/Link>/);
});

test("renameRoutePath keeps the values links put in params, templates included", async () => {
  const changes = await edit(app, "src/App.tsx", `return rr.renameRoutePath(rr.routes(root).find((r) => r.path === "/users/:id"), "/people/:id");`, {});
  assert.match(changes["src/users.tsx"]!, /path="\/people\/:id"/);
  assert.match(changes["src/nav.tsx"]!, /<NavLink to=\{`\/people\/\$\{id\}`\}>/);
});

test("renameRoutePath refuses a new path that drops a param, and while links reach below a non-exact route", async () => {
  const checks = `const rs = rr.routes(root);
    return [
      rr.canRenameRoutePath(rs.find((r) => r.path === "/team/:teamId"), "/team"),
      rr.canRenameRoutePath(rs.find((r) => r.path === "/users"), "/people"),
      rr.canRenameRoutePath(rs.find((r) => r.path === "/team/:teamId"), "/squad/:teamId"),
    ];`;
  assert.deepEqual(await query(app, "src/App.tsx", checks), [false, false, true]);
});

test("removeRoute removes a route no link names, and refuses one a link still reaches", async () => {
  const changes = await edit(app, "src/App.tsx", `return rr.removeRoute(rr.findRoutes(root).find((r) => r.path === "/legal"));`);
  assert.doesNotMatch(changes["src/App.tsx"]!, /\/legal/);
  assert.equal(await query(app, "src/App.tsx", `return rr.canRemoveRoute(rr.findRoutes(root).find((r) => r.path === "/about"));`), false);
});
