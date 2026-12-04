import { test } from "node:test";
import assert from "node:assert/strict";

import { fileRouteStatement, rootRouteStatement, routeFilePath, routeIdOfFolders, routeSegment } from "../src/file-routes.ts";

test("segments are spelled as the generator reads them", () => {
  const { literal, param, splat, pathlessLayout, group } = routeSegment;
  assert.deepEqual([literal("users"), literal("robots.txt"), param("id"), splat(), pathlessLayout("auth"), group("marketing")], ["users", "robots[.]txt", "$id", "$", "_auth", "(marketing)"]);
});

test("a folder's index, own and splat routes have their files and ids", () => {
  const folders = ["_auth", "users", "$id"];
  assert.equal(routeFilePath("src/routes", folders, "index"), "src/routes/_auth/users/$id/index.tsx");
  assert.equal(routeFilePath("src/routes", folders, "route", "ts"), "src/routes/_auth/users/$id/route.ts");
  assert.equal(routeFilePath("src/routes", ["docs"], "splat"), "src/routes/docs/$.tsx");
  assert.equal(routeIdOfFolders(folders, "index"), "/_auth/users/$id/");
  assert.equal(routeIdOfFolders(folders), "/_auth/users/$id");
  assert.equal(routeIdOfFolders(["robots[.]txt"]), "/robots.txt");
  assert.equal(routeIdOfFolders([], "index"), "/");
});

test("a route statement lists its options in the order given, with notes as comment lines", () => {
  assert.equal(
    fileRouteStatement("/users/$id/", [
      { name: "loader", value: "({ params }) => loadUser(params.id)" },
      { note: "pendingComponent: left out" },
      { name: "component", value: "User" },
    ]),
    `export const Route = createFileRoute("/users/$id/")({
  loader: ({ params }) => loadUser(params.id),
  // pendingComponent: left out
  component: User,
});
`,
  );
  assert.equal(
    rootRouteStatement("{ queryClient: QueryClient }", [{ name: "component", value: "Root" }]),
    `export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Root,
});
`,
  );
});
