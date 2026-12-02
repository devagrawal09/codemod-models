import assert from "node:assert/strict";
import { test } from "node:test";
import { dataRouter, declarative } from "./fixtures.ts";
import { edit, error } from "./helpers.ts";

test.describe("renameRoutePath", () => {
  test("a route object's path and the absolute links into it change", async () => {
    const app = { ...dataRouter, "src/main.tsx": dataRouter["src/main.tsx"].replace('to="users/1"', 'to="/users/1"') };
    const id = `rr.routes(root).find((r) => r.path === "users/:id")`;
    const changes = await edit(app, "src/main.tsx", `return rr.renameRoutePath(${id}, "/people/:id");`);
    assert.match(changes["src/main.tsx"]!, /path: "people\/:id"[\s\S]*to="\/people\/1"[\s\S]*navigate\("\/people\/2"\)/);
  });

  test("a relative link whose target moves throws, naming where it is", async () => {
    const id = `rr.routes(root).find((r) => r.path === "users/:id")`;
    assert.match(await error(dataRouter, "src/main.tsx", `return rr.renameRoutePath(${id}, "/people/:id");`), /src\/main\.tsx:\d+: relative link "users\/1" would point elsewhere/);
  });

});

test.describe("renameParam", () => {
  test("a declarative route's param renames in its <Route> and in useParams() destructuring", async () => {
    const changes = await edit(declarative, "src/app.tsx", `return rr.renameParam(rr.routes(root)[1], "teamId", "id");`);
    assert.match(changes["src/app.tsx"]!, /path="teams\/:id"[\s\S]*const \{ id: teamId \} = RR\.useParams\(\)/);
  });

});

test.describe("addRoute", () => {
  test("a data route goes into the parent object's children", async () => {
    const changes = await edit(dataRouter, "src/main.tsx", `return rr.addRoute(root, { parent: rr.routes(root).find((r) => r.path === "/reports"), path: "weekly", element: "<Weekly />" });`);
    assert.match(changes["src/main.tsx"]!, /\{ path: "\/reports", lazy: \(\) => import\("\.\/reports"\), children: \[\{ path: "weekly", element: <Weekly \/> \}\] \}/);
  });

  test("a declarative route goes inside its parent <Route>", async () => {
    const changes = await edit(declarative, "src/app.tsx", `return rr.addRoute(root, { parent: rr.routes(root)[0], path: "contact", element: "<Contact />" });`);
    assert.match(changes["src/app.tsx"]!, /<Route path="about" element=\{<About \/>\} \/>\n\s*<Route path="contact" element=\{<Contact \/>\} \/>/);
  });

});

test("ensureApi imports from react-router-dom", async () => {
  const changes = await edit(dataRouter, "src/user.tsx", `return [rr.ensureApi(root, "Link").edit];`);
  assert.equal(changes["src/user.tsx"]!.split("\n")[0], 'import { useParams, Link } from "react-router-dom";');
});
