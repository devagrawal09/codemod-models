import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, symlinkSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { SHOP } from "./fixture.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/rename-procedure/", import.meta.url));
/** The nearest node_modules/codemod above the package: its own, or the workspace root's. */
let codemod = fileURLToPath(new URL("..", import.meta.url));
while (!existsSync(`${codemod}/node_modules/codemod`) && dirname(codemod) !== codemod) codemod = dirname(codemod);
for (const [name, target] of [["@codemod-models/orpc-1", fileURLToPath(new URL("..", import.meta.url))], ["codemod", `${codemod}/node_modules/codemod`]] as const) {
  const link = `${EXAMPLE}node_modules/${name}`;
  if (lstatSync(link, { throwIfNoEntry: false })) continue;
  mkdirSync(dirname(link), { recursive: true });
  symlinkSync(target, link, "dir");
}

test("the rename-procedure example renames planet.find in its router and in the client's query and direct calls", async () => {
  const run = await runWorkflow(`${EXAMPLE}workflow.ts`, { host: "quickjs", params: { from: "planet.find", to: "lookup" }, target: SHOP });
  assert.deepEqual(run.changes, {
    "src/server/planets.ts": SHOP["src/server/planets.ts"]!.replace("  find,\n", "  lookup: find,\n"),
    "src/client/Planet.tsx": SHOP["src/client/Planet.tsx"]!.replaceAll("planet.find", "planet.lookup"),
  });
});
