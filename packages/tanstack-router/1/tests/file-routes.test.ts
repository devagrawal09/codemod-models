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
  assert.equal(routeIdOfFolders(["docs"], "splat"), "/docs/$");
  assert.equal(routeIdOfFolders(["docs", "$"], "splat"), "/docs/$");
  assert.equal(routeIdOfFolders(folders, "index"), "/_auth/users/$id/");
  assert.equal(routeIdOfFolders(folders), "/_auth/users/$id");
  assert.equal(routeIdOfFolders(["robots[.]txt"]), "/robots.txt");
  assert.equal(routeIdOfFolders([], "index"), "/");
});

test("literal route spellings match the generator for escaped, unicode and nested names", () => {
  const folders = ["café au lait", "-draft", "a.b", "money$here"].map(routeSegment.literal);
  assert.ok(folders.every(folder => typeof folder === "string"));
  assert.equal(routeFilePath("src/routes", folders, "route"), "src/routes/café au lait/[-]draft/a[.]b/money$here/route.tsx");
  assert.equal(routeIdOfFolders(folders), "/café au lait/-draft/a.b/money$here");
  assert.equal(routeIdOfFolders(["[index]", "(blog)", "$id", "中"], "index"), "/index/(blog)/$id/中/");
  assert.deepEqual(["index", "route", "lazy"].map(routeSegment.literal), ["[index]", "[route]", "[lazy]"]);
  for (const ambiguous of ["$price", "_foo", "literal_", "(group)", "[value]"]) {
    assert.deepEqual(routeSegment.literal(ambiguous), {
      kind: "unknown", name: ambiguous, why: `no unambiguous TanStack file-route id for ${JSON.stringify(ambiguous)}`,
    });
  }
  for (const unknown of [routeSegment.param("a.b"), routeSegment.group("g)"), routeSegment.pathlessLayout("x_")]) {
    assert.ok(typeof unknown !== "string" && unknown.kind === "unknown");
  }
});

test("route notes spanning multiple lines remain comments", () => {
  assert.equal(fileRouteStatement("/space here", [{ note: "first\r\nsecond\u2028third" }]),
    'export const Route = createFileRoute("/space here")({\n  // first\n  // second\n  // third\n});\n');
});

test("dots in generated group and pathless layout labels don't introduce route segments", () => {
  const group = routeSegment.group("shop.v2");
  assert.equal(group, "(shop[.]v2)");
  assert.ok(typeof group === "string");
  assert.equal(routeSegment.pathlessLayout("shop.v2"), "_shop[.]v2");
  assert.equal(routeIdOfFolders([group, "products"], "index"), "/(shop.v2)/products/");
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
