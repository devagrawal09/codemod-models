import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pyModels } from "../src/py-models.ts";

test("pyModels is PyPI crypto tier 1, in order, one pypi library each", () => {
  const tiers = JSON.parse(readFileSync(new URL("../../../docs/security-models/data/tiers.json", import.meta.url), "utf8"));
  const libraries = pyModels.flatMap((model) => model().security());
  assert.deepEqual(libraries.map((library) => library.library.name), tiers.ecosystems.pypi.crypto.tier1);
  assert.deepEqual(tiers.ecosystems.pypi.crypto.modeled, tiers.ecosystems.pypi.crypto.tier1);
  for (const library of libraries) assert.equal(library.library.ecosystem, "pypi", library.library.name);
});
