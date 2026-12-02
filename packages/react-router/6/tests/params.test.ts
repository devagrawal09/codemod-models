import assert from "node:assert/strict";
import { test } from "node:test";
import { dataRouter, declarative } from "./fixtures.ts";
import { query } from "./helpers.ts";

test("a data route reads params in its inline loader and in the component its element renders", async () => {
  const id = `rr.routes(root).find((r) => r.path === "users/:id").id`;
  assert.deepEqual(await query(dataRouter, "src/main.tsx", `return rr.findParamUses(rr.routeById(root, ${id})).map((u) => u.via);`), ["loader", "useParams"]);
});

test("useParams() through a namespace import counts", async () => {
  assert.deepEqual(await query(declarative, "src/app.tsx", `return rr.findParamUses(rr.routes(root)[1]).map((u) => u.name);`), ["teamId"]);
});
