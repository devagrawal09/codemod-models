import assert from "node:assert/strict";
import { test } from "node:test";
import { dataRouter, declarative, fileRoutes, framework } from "./fixtures.ts";
import { edit, error } from "./helpers.ts";

const byId = (id: string) => `rr.routeById(root, ${JSON.stringify(id)})`;

test.describe("renameRoutePath", () => {
  test("a routes.ts path changes, and links, redirects and href() patterns follow", async () => {
    const changes = await edit(framework, "app/root.tsx", `return rr.renameRoutePath(${byId("routes/users")}, "/members");`);
    assert.deepEqual(Object.keys(changes), ["app/routes.ts", "app/routes/home.tsx"]);
  });

  test("links keep their params, query and template substitutions", async () => {
    const changes = await edit(framework, "app/root.tsx", `return rr.renameRoutePath(${byId("routes/users")}, "/members");`);
    assert.match(changes["app/routes/home.tsx"]!, /<Link to="\/members">Users<\/Link>\n\s*<Link to=\{`\/members\/\$\{id\}\?tab=posts`\}>Profile<\/Link>\n\s*<a href=\{href\("\/members\/:id", \{ id \}\)\}>/);
  });

  test("a nested route's path string stays relative to its parent", async () => {
    const changes = await edit(framework, "app/root.tsx", `return rr.renameRoutePath(${byId("routes/user")}, "/users/by-id/:id");`);
    assert.match(changes["app/routes.ts"]!, /route\("by-id\/:id", "routes\/user\.tsx"\)/);
  });

  test("a file route moves with its descendants, folder routes whole, and route id strings follow", async () => {
    const changes = await edit(fileRoutes, "app/root.tsx", `return rr.renameRoutePath(${byId("routes/users")}, "/members");`);
    assert.deepEqual(changes, {
      "app/routes/_index.tsx": fileRoutes["app/routes/_index.tsx"].replace("/users/3/edit", "/members/3/edit"),
      "app/routes/members.tsx": fileRoutes["app/routes/users.tsx"],
      "app/routes/members.$id.tsx": fileRoutes["app/routes/users.$id.tsx"].replace('"routes/users.$id"', '"routes/members.$id"'),
      "app/routes/members.$id.edit/route.tsx": fileRoutes["app/routes/users.$id.edit/route.tsx"],
      "app/routes/members.$id.edit/helper.ts": fileRoutes["app/routes/users.$id.edit/helper.ts"],
      "app/routes/users.tsx": null,
      "app/routes/users.$id.tsx": null,
      "app/routes/users.$id.edit/route.tsx": null,
      "app/routes/users.$id.edit/helper.ts": null,
    });
  });

  test("a moved framework module's ./+types import follows its new name", async () => {
    const app = {
      ...fileRoutes,
      "package.json": framework["package.json"],
      "app/routes/users.tsx": `import type { Route } from "./+types/users";\nexport default function Users(_: Route.ComponentProps) {\n  return null;\n}\n`,
    };
    const changes = await edit(app, "app/root.tsx", `return rr.renameRoutePath(${byId("routes/users")}, "/members");`);
    assert.match(changes["app/routes/members.tsx"]!, /from "\.\/\+types\/members"/);
  });

  test("relative imports of a moved module are rewritten", async () => {
    const app = { ...fileRoutes, "app/lib.ts": `export { default as Users } from "./routes/users";\n` };
    const changes = await edit(app, "app/root.tsx", `return rr.renameRoutePath(${byId("routes/users")}, "/members");`);
    assert.equal(changes["app/lib.ts"], `export { default as Users } from "./routes/members";\n`);
  });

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

  test("a path outside the parent's throws", async () => {
    assert.match(await error(framework, "app/root.tsx", `return rr.renameRoutePath(${byId("routes/user")}, "/people/:id");`), /\/people\/:id is not under \/users/);
  });

  test("a link that needs a param the new path drops throws", async () => {
    assert.match(await error(framework, "app/root.tsx", `return rr.renameRoutePath(${byId("routes/user")}, "/users/me");`), /app\/routes\/home\.tsx:\d+: \/users\/me drops :id, which this link fills/);
  });
});

test.describe("renameParam", () => {
  test("the pattern, params reads, useParams' type and href() params objects change; URLs don't", async () => {
    const changes = await edit(framework, "app/root.tsx", `return rr.renameParam(${byId("routes/user")}, "id", "userId");`);
    assert.deepEqual(
      [changes["app/routes.ts"]!.includes('route(":userId"'), changes["app/routes/user.tsx"], changes["app/routes/home.tsx"]!.includes('href("/users/:userId", { userId: id })'), changes["app/routes/home.tsx"]!.includes("`/users/${id}?tab=posts`")],
      [
        true,
        framework["app/routes/user.tsx"].replace("params.id", "params.userId").replace("const { id } = useParams<{ id: string }>()", "const { userId: id } = useParams<{ userId: string }>()"),
        true,
        true,
      ],
    );
  });

  test("a file route's $param renames in its file name and its descendants'", async () => {
    const changes = await edit(fileRoutes, "app/root.tsx", `return rr.renameParam(${byId("routes/users.$id.edit")}, "id", "userId");`);
    assert.deepEqual(Object.keys(changes).sort(), [
      "app/routes/users.$id.edit/helper.ts",
      "app/routes/users.$id.edit/route.tsx",
      "app/routes/users.$id.tsx",
      "app/routes/users.$userId.edit/helper.ts",
      "app/routes/users.$userId.edit/route.tsx",
      "app/routes/users.$userId.tsx",
    ]);
  });

  test("a declarative route's param renames in its <Route> and in useParams() destructuring", async () => {
    const changes = await edit(declarative, "src/app.tsx", `return rr.renameParam(rr.routes(root)[1], "teamId", "id");`);
    assert.match(changes["src/app.tsx"]!, /path="teams\/:id"[\s\S]*const \{ id: teamId \} = RR\.useParams\(\)/);
  });

  test("renaming to a param the path already has throws", async () => {
    assert.match(await error(framework, "app/root.tsx", `return rr.renameParam(${byId("routes/user")}, "id", "id");`), /already has a param :id/);
  });
});

test.describe("addRoute", () => {
  test("in routes.ts, a child route() goes into the parent's children, with a new module", async () => {
    const changes = await edit(framework, "app/root.tsx", `return rr.addRoute(root, { parent: ${byId("routes/users")}, path: "new" });`);
    assert.deepEqual(changes, {
      "app/routes.ts": framework["app/routes.ts"].replace('route(":id", "routes/user.tsx"),', 'route(":id", "routes/user.tsx"),\n    route("new", "routes/users.new.tsx"),'),
      "app/routes/users.new.tsx": "export default function UsersNew() {\n  return null;\n}\n",
    });
  });

  test("an index route uses index(), importing it when routes.ts doesn't yet", async () => {
    const app = { ...framework, "app/routes.ts": `import { route } from "@react-router/dev/routes";\nexport default [route("users", "routes/users.tsx", [route(":id", "routes/user.tsx")])];\n` };
    const changes = await edit(app, "app/root.tsx", `return rr.addRoute(root, { parent: ${byId("routes/users")}, index: true, file: "routes/users.list.tsx" });`);
    assert.equal(changes["app/routes.ts"], `import { route, index } from "@react-router/dev/routes";\nexport default [route("users", "routes/users.tsx", [route(":id", "routes/user.tsx"), index("routes/users.list.tsx")])];\n`);
  });

  test("with file routes, a new route is a new file named for its path under the parent", async () => {
    const changes = await edit(fileRoutes, "app/root.tsx", `return rr.addRoute(root, { parent: ${byId("routes/users.$id")}, path: "settings" });`);
    assert.deepEqual(Object.keys(changes), ["app/routes/users.$id.settings.tsx"]);
  });

  test("a data route goes into the parent object's children", async () => {
    const changes = await edit(dataRouter, "src/main.tsx", `return rr.addRoute(root, { parent: rr.routes(root).find((r) => r.path === "/reports"), path: "weekly", element: "<Weekly />" });`);
    assert.match(changes["src/main.tsx"]!, /\{ path: "\/reports", lazy: \(\) => import\("\.\/reports"\), children: \[\{ path: "weekly", element: <Weekly \/> \}\] \}/);
  });

  test("a declarative route goes inside its parent <Route>", async () => {
    const changes = await edit(declarative, "src/app.tsx", `return rr.addRoute(root, { parent: rr.routes(root)[0], path: "contact", element: "<Contact />" });`);
    assert.match(changes["src/app.tsx"]!, /<Route path="about" element=\{<About \/>\} \/>\n\s*<Route path="contact" element=\{<Contact \/>\} \/>/);
  });

  test("a path that is already a route throws", async () => {
    assert.match(await error(framework, "app/root.tsx", `return rr.addRoute(root, { parent: ${byId("routes/users")}, path: ":id" });`), /\/users\/:id is already a route \(routes\/user\)/);
  });
});

test.describe("removeRoute", () => {
  test("removing a routes.ts route removes its route() call, and its modules with deleteModule", async () => {
    const changes = await edit(framework, "app/root.tsx", `return rr.removeRoute(${byId("routes/stats")}, { deleteModule: true });`);
    assert.deepEqual(changes, { "app/routes.ts": framework["app/routes.ts"].replace('...prefix("admin", [])', "").replace('route("stats", "routes/stats.tsx")', ""), "app/routes/stats.tsx": null });
  });

  test("removing a file route deletes its files and its descendants'", async () => {
    const changes = await edit(fileRoutes, "app/root.tsx", `return rr.removeRoute(${byId("routes/users.$id")}, { keepLinks: true });`);
    assert.deepEqual(changes, { "app/routes/users.$id.tsx": null, "app/routes/users.$id.edit/route.tsx": null, "app/routes/users.$id.edit/helper.ts": null });
  });

  test("a link into a removed route throws, naming the link", async () => {
    assert.match(await error(fileRoutes, "app/root.tsx", `return rr.removeRoute(${byId("routes/users.$id")});`), /app\/routes\/_index\.tsx:4: Link "\/users\/3\/edit" links to routes\/users\.\$id\.edit/);
  });
});

test("ensureApi imports from the module the app's version uses", async () => {
  const body = `return [rr.ensureApi(root, "Link").edit];`;
  const changes = await Promise.all([edit(framework, "app/root.tsx", body), edit(fileRoutes, "app/root.tsx", body), edit(dataRouter, "src/user.tsx", body)]);
  assert.deepEqual(changes.map((c) => Object.values(c)[0]!.split("\n")[0]), ['import { Link } from "react-router";', 'import { Link } from "@remix-run/react";', 'import { useParams, Link } from "react-router-dom";']);
});
