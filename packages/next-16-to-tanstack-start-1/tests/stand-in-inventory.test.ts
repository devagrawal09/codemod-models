import assert from "node:assert/strict";
import { test } from "node:test";
import { STAND_IN_FILES } from "../stand-ins.generated.ts";
import { infrastructure, names, runtimeExports, scenarios } from "./stand-in-inventory.ts";

test("every embedded stand-in and runtime export has an environment or render case", () => {
  const render = Object.assign({}, ...Object.values(scenarios)) as Record<string, string>;
  const declared = new Map<string, string[]>([
    ...Object.entries(infrastructure).map(([path, [, exports]]) => [path, names(exports)] as const),
    ...Object.entries(render).map(([path, exports]) => [path, names(exports)] as const),
  ]);
  assert.deepEqual([...declared.keys()].sort(), Object.keys(STAND_IN_FILES).sort(), "classify every embedded stand-in");
  for (const [path, exports] of declared) {
    assert.deepEqual(runtimeExports(path), exports.sort(), path);
  }
});
