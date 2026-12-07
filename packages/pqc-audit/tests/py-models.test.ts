import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("pyModels is PyPI crypto tier 1, in order, one pypi library each", async (t) => {
  let pyModels: readonly { (): { security: () => { library: { name: string; ecosystem: string } }[] } }[];
  try {
    pyModels = (await import("../src/py-models.ts")).pyModels;
  } catch {
    t.skip("package imports are not linked (no node_modules)");
    return;
  }
  const tiers = JSON.parse(readFileSync(new URL("../../../docs/security-models/data/tiers.json", import.meta.url), "utf8"));
  const libraries = pyModels.flatMap((model) => model().security());
  assert.deepEqual(libraries.map((library) => library.library.name), tiers.ecosystems.pypi.crypto.tier1);
  assert.deepEqual(tiers.ecosystems.pypi.crypto.modeled, tiers.ecosystems.pypi.crypto.tier1);
  for (const library of libraries) assert.equal(library.library.ecosystem, "pypi", library.library.name);
});
