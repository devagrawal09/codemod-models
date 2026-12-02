import assert from "node:assert/strict";
import { test } from "node:test";
import { fileRoutes } from "./fixtures.ts";
import { query } from "./helpers.ts";

test("linksTo lists the links that reach a file route", async () => {
  assert.deepEqual(await query(fileRoutes, "app/root.tsx", `return rr.linksTo(rr.routeById(root, "routes/users.$id.edit")).map((l) => l.to);`), ["/users/3/edit"]);
});
