import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, output, run } from "./harness.ts";

const names = `return findModels(root).map((m) => m.name);`;
const model = `from pydantic import BaseModel\nclass User(BaseModel):\n    id: int\n`;

const manifests: [string, string, string][] = [
  ["a pinned requirements file", "requirements.txt", "pydantic==2.9.2\n"],
  ["a range", "requirements/base.in", "pydantic[email]>=2.4,<3\n"],
  ["a PEP 621 pyproject", "pyproject.toml", `[project]\nname = "app"\ndependencies = ["pydantic>=2"]\n`],
  ["a Poetry pyproject", "pyproject.toml", `[tool.poetry.dependencies]\npydantic = "^2.5"\n`],
];

for (const [name, file, text] of manifests) {
  test(`a project declaring pydantic 2 in ${name} is read`, async () => {
    const r = await run(names, { [file]: text, "app/m.py": model });
    assert.deepEqual(output(r, "app/m.py"), ["User"]);
  });
}

test("a project on pydantic 1 throws, naming the declaration and checkVersion", async () => {
  const r = await run(names, { "requirements.txt": "pydantic==1.10.21\n", "app/m.py": model });
  assert.match(failure(r, "app/m.py"), /app\/m\.py: requirements\.txt:1 pydantic==1\.10\.21 is pydantic 1; pydantic\(\) reads Pydantic 2 \(pass pydantic\(\{ checkVersion: false \}\)/);
});

test("a file with no manifest declaring pydantic throws", async () => {
  const r = await run(names, { "requirements.txt": "fastapi\n", "app/m.py": model });
  assert.match(failure(r, "app/m.py"), /no pyproject\.toml.*declares pydantic/);
});

test("checkVersion: false reads a pydantic 1 project", async () => {
  const r = await run(names, { "requirements.txt": "pydantic==1.10.21\n", "app/m.py": model }, { options: "{ checkVersion: false }" });
  assert.deepEqual(output(r, "app/m.py"), ["User"]);
});

test("an unknown option throws", async () => {
  const r = await run(names, { "app/m.py": model }, { options: "{ major: 2 }" });
  assert.match(failure(r, "app/m.py"), /unknown option "major"/);
});
