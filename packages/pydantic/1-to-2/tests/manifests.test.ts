import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

/** `path`'s text after the bump (the callback runs on a Python file and bumps `path`). */
async function bump(path: string, text: string, settings = false): Promise<unknown> {
  const r = await run(`return bumpManifest(${JSON.stringify(path)}, files.read(${JSON.stringify(path)}), { settings: ${settings} });`, { [path]: text, "a.py": "" });
  return output(r);
}

test("a requirements pin becomes >=2,<3, keeping extras and markers", async () => {
  assert.deepEqual(await bump("requirements.txt", `pydantic[email]==1.10.21 ; python_version >= "3.8"\nfastapi==0.100.0\n`), {
    text: `pydantic[email]>=2,<3 ; python_version >= "3.8"\nfastapi==0.100.0\n`,
    notes: [],
  });
});

test("BaseSettings adds pydantic-settings after pydantic", async () => {
  assert.equal(((await bump("requirements.in", "pydantic>=1.8,<2\n", true)) as { text: string }).text, "pydantic>=2,<3\npydantic-settings>=2,<3\n");
});

test("the dotenv extra goes, and pydantic-settings takes its place", async () => {
  assert.equal(((await bump("requirements.txt", "pydantic[dotenv]==1.10.21\n")) as { text: string }).text, "pydantic>=2,<3\npydantic-settings>=2,<3\n");
});

test("a pyproject dependency string is bumped in place", async () => {
  const before = `[project]\ndependencies = [\n    "pydantic>=1.10,<2",\n]\n`;
  assert.equal(((await bump("pyproject.toml", before, true)) as { text: string }).text, `[project]\ndependencies = [\n    "pydantic>=2,<3",\n    "pydantic-settings>=2,<3",\n]\n`);
});

test("a Poetry table entry becomes ^2", async () => {
  const before = `[tool.poetry.dependencies]\npython = "^3.10"\npydantic = "^1.10"\n`;
  assert.equal(((await bump("pyproject.toml", before)) as { text: string }).text, `[tool.poetry.dependencies]\npython = "^3.10"\npydantic = "^2"\n`);
});

test("a hash-pinned line is left and noted", async () => {
  const before = "pydantic==1.10.21 \\\n    --hash=sha256:abc\n";
  assert.deepEqual(await bump("requirements.txt", before), { text: null, notes: ["requirements.txt:1: pins pydantic with hashes; regenerate it with pydantic>=2,<3"] });
});

test("a compiled requirements file is noted for recompiling", async () => {
  const before = "pydantic==1.10.21\n    # via fastapi\n";
  assert.deepEqual(((await bump("requirements.txt", before)) as { notes: string[] }).notes, ["requirements.txt: is compiled; recompile it from its source so pydantic-core and the rest match"]);
});

test("a manifest already on pydantic 2 is left", async () => {
  assert.deepEqual(await bump("requirements.txt", "pydantic==2.9.2\n"), { text: null, notes: [] });
});
