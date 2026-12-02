import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, output, run } from "./harness.ts";

const names = `return findModels(root).map((m) => m.name);`;
const model = `from pydantic import BaseModel\nclass User(BaseModel):\n    id: int\n`;

const manifests: [string, string, string][] = [
  ["a pinned requirements file", "requirements.txt", "pydantic==1.10.21\n"],
  ["a requirements range with extras", "requirements/base.in", "pydantic[email]>=1.8,<2.0  # api\n"],
  ["an upper bound only", "requirements.txt", "pydantic<2\n"],
  ["a PEP 621 pyproject", "pyproject.toml", `[project]\nname = "app"\ndependencies = ["fastapi", "pydantic>=1.10,<2"]\n`],
  ["a Poetry pyproject", "pyproject.toml", `[tool.poetry.dependencies]\npython = "^3.10"\npydantic = { version = "^1.10", extras = ["email"] }\n`],
  ["setup.py", "setup.py", `from setuptools import setup\nsetup(name="app", install_requires=["pydantic~=1.9"])\n`],
  ["setup.cfg", "setup.cfg", `[options]\ninstall_requires =\n    pydantic>=1.7.4\n`],
  ["a Pipfile", "Pipfile", `[packages]\npydantic = "==1.10.2"\n`],
];

for (const [name, file, text] of manifests) {
  test(`a project declaring pydantic 1 in ${name} is read`, async () => {
    const r = await run(names, { [file]: text, "app/m.py": model });
    assert.deepEqual(output(r, "app/m.py"), ["User"]);
  });
}

test("on pydantic 2, only pydantic.v1 serves Pydantic 1", async () => {
  const r = await run(`return findApiUses(root).map((u) => u.node.text());`, {
    "requirements.txt": "pydantic==2.7.1\n",
    "app/m.py": `import pydantic\nfrom pydantic import v1\nA = pydantic.BaseModel\nB = v1.BaseModel\nC = pydantic.v1.Field\n`,
  });
  assert.deepEqual(output(r), ["v1.BaseModel", "pydantic.v1.Field"]);
});

test("the nearest manifest that declares pydantic decides", async () => {
  const r = await run(names, {
    "requirements.txt": "pydantic==2.7.1\n",
    "legacy/pyproject.toml": `[project]\ndependencies = ["pydantic==1.10.13"]\n`,
    "legacy/app/m.py": model,
  });
  assert.deepEqual(output(r, "legacy/app/m.py"), ["User"]);
});

test("a file with no manifest declaring pydantic throws, naming checkVersion", async () => {
  const r = await run(names, { "requirements.txt": "fastapi\n", "app/m.py": model });
  assert.match(failure(r, "app/m.py"), /app\/m\.py: no pyproject\.toml.*declares pydantic.*checkVersion: false/);
});

test("an unconstrained declaration throws, saying it doesn't name a major", async () => {
  const r = await run(names, { "requirements.txt": "pydantic\n", "app/m.py": model });
  assert.match(failure(r, "app/m.py"), /requirements\.txt:1 pydantic doesn't say which pydantic major/);
});

test("checkVersion: false reads a file no manifest covers", async () => {
  const r = await run(names, { "setup.cfg": "[metadata]\nname = x\n", "app/m.py": model }, { options: "{ checkVersion: false }" });
  assert.deepEqual(output(r, "app/m.py"), ["User"]);
});

test("an unknown option throws", async () => {
  const r = await run(names, { "app/m.py": model }, { options: "{ version: 1 }" });
  assert.match(failure(r, "app/m.py"), /unknown option "version"/);
});
