import assert from "node:assert/strict";
import { test } from "node:test";
import { fileRoutes } from "./fixtures.ts";
import { query } from "./helpers.ts";

test("a route's params uses include its descendants' (they see the same params)", async () => {
  const body = `return rr.findParamUses(rr.routeById(root, "routes/users.$id")).map((u) => u.routeId);`;
  assert.deepEqual(await query(fileRoutes, "app/root.tsx", body), ["routes/users.$id", "routes/users.$id.edit"]);
});

test("useRouteLoaderData(id) comes from the loader of the route with that id", async () => {
  assert.equal(await query(fileRoutes, "app/routes/users.$id.tsx", `return rr.dataSourceOf(root.find({ rule: { kind: "call_expression", regex: "^useRouteLoaderData" } })).routeId;`), "routes/users.$id");
});
