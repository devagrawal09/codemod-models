/** The target's Node version: ranges, LTS codenames, and where the evidence is. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { query } from "./helpers.ts";

test("admitsNodeBelow: ranges, versions, LTS codenames, any bound", async () => {
  const rows = await query({ "a.js": "" }, "a.js", `return [
    [">=16", 18], [">=18", 18], ["^18 || ^20", 18], ["16.x", 18], ["18 - 20", 18], ["lts/gallium", 18], ["lts/hydrogen", 18],
    ["lts/*", 18], ["garbage", 18], [">=20.6", [20, 11, 0]], ["^20.11.0", [20, 11, 0]], ["lts/iron", 22], ["22", 22],
  ].map(([range, below]) => m.admitsNodeBelow(range, below));`);
  assert.deepEqual(rows, [true, false, false, true, false, true, false, false, false, true, false, true, false]);
});

test("nodeTargetBelow: package.json engines, .nvmrc and CI, nearest first; oldNodeTarget is below 18", async () => {
  const target = {
    "package.json": JSON.stringify({ engines: { node: ">=20.11" } }),
    "apps/web/.nvmrc": "20.10.0\n",
    "apps/web/src/a.js": "",
    "apps/api/src/a.js": "",
    ".github/workflows/ci.yml": "jobs:\n  test:\n    strategy:\n      matrix:\n        node-version: [22, 24]\n",
  };
  const rows = await query(target, "apps/web/src/a.js", `return [
    m.nodeTargetBelow("apps/web/src/a.js", [20, 11, 0]),
    m.nodeTargetBelow("apps/api/src/a.js", [20, 11, 0]) ?? null,
    m.nodeTargetBelow("apps/api/src/a.js", 22),
    m.oldNodeTarget("apps/web/src/a.js") ?? null,
  ];`);
  assert.deepEqual(rows, [
    { source: "apps/web/.nvmrc" },
    null,
    { source: "package.json engines.node" },
    null,
  ]);
});
