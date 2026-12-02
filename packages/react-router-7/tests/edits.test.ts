import assert from "node:assert/strict";
import { test } from "node:test";
import { fileRoutes, framework } from "./fixtures.ts";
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

  test("a moved file route module's ./+types import follows its new name", async () => {
    const changes = await edit(fileRoutes, "app/root.tsx", `return rr.renameRoutePath(${byId("routes/users")}, "/members");`);
    assert.match(changes["app/routes/members.tsx"]!, /from "\.\/\+types\/members"/);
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

  test("a path that is already a route throws", async () => {
    assert.match(await error(framework, "app/root.tsx", `return rr.addRoute(root, { parent: ${byId("routes/users")}, path: ":id" });`), /\/users\/:id is already a route \(routes\/user\)/);
  });
});

test.describe("removeRoute", () => {
  test("removing a routes.ts route removes its route() call, and its modules with deleteModule", async () => {
    const changes = await edit(framework, "app/root.tsx", `return rr.removeRoute(${byId("routes/stats")}, { deleteModule: true });`);
    assert.deepEqual(changes, { "app/routes.ts": framework["app/routes.ts"].replace('...prefix("admin", [])', "").replace('route("stats", "routes/stats.tsx")', ""), "app/routes/stats.tsx": null });
  });
});

test("ensureApi imports from the module that exports the API's kind", async () => {
  const changes = await edit(framework, "app/root.tsx", `return [rr.ensureApi(root, "Link").edit];`);
  assert.equal(changes["app/root.tsx"]!.split("\n")[0], 'import { Link } from "react-router";');
});
