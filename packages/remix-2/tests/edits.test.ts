import assert from "node:assert/strict";
import { test } from "node:test";
import { fileRoutes } from "./fixtures.ts";
import { edit, error } from "./helpers.ts";

const byId = (id: string) => `rr.routeById(root, ${JSON.stringify(id)})`;

test.describe("renameRoutePath", () => {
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

  test("relative imports of a moved module are rewritten", async () => {
    const app = { ...fileRoutes, "app/lib.ts": `export { default as Users } from "./routes/users";\n` };
    const changes = await edit(app, "app/root.tsx", `return rr.renameRoutePath(${byId("routes/users")}, "/members");`);
    assert.equal(changes["app/lib.ts"], `export { default as Users } from "./routes/members";\n`);
  });
});

test("renameParam: a file route's $param renames in its file name and its descendants'", async () => {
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

test("addRoute: a new route is a new file named for its path under the parent", async () => {
  const changes = await edit(fileRoutes, "app/root.tsx", `return rr.addRoute(root, { parent: ${byId("routes/users.$id")}, path: "settings" });`);
  assert.deepEqual(Object.keys(changes), ["app/routes/users.$id.settings.tsx"]);
});

test.describe("removeRoute", () => {
  test("removing a file route deletes its files and its descendants'", async () => {
    const changes = await edit(fileRoutes, "app/root.tsx", `return rr.removeRoute(${byId("routes/users.$id")}, { keepLinks: true });`);
    assert.deepEqual(changes, { "app/routes/users.$id.tsx": null, "app/routes/users.$id.edit/route.tsx": null, "app/routes/users.$id.edit/helper.ts": null });
  });

  test("a link into a removed route throws, naming the link", async () => {
    assert.match(await error(fileRoutes, "app/root.tsx", `return rr.removeRoute(${byId("routes/users.$id")});`), /app\/routes\/_index\.tsx:4: Link "\/users\/3\/edit" links to routes\/users\.\$id\.edit/);
  });
});

test("ensureApi imports components from @remix-run/react", async () => {
  const changes = await edit(fileRoutes, "app/root.tsx", `return [rr.ensureApi(root, "Link").edit];`);
  assert.equal(changes["app/root.tsx"]!.split("\n")[0], 'import { Link } from "@remix-run/react";');
});
