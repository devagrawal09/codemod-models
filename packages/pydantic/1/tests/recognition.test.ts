import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const names = `return findModels(root).map((m) => m.name);`;

const imports: [string, string][] = [
  ["the BaseModel import", `from pydantic import BaseModel\nclass User(BaseModel):\n    id: int\n`],
  ["an aliased import", `from pydantic import BaseModel as Base\nclass User(Base):\n    id: int\n`],
  ["the pydantic module", `import pydantic\nclass User(pydantic.BaseModel):\n    id: int\n`],
  ["an aliased module", `import pydantic as pd\nclass User(pd.BaseModel):\n    id: int\n`],
  ["a submodule import", `from pydantic.main import BaseModel\nclass User(BaseModel):\n    id: int\n`],
  ["pydantic.v1", `from pydantic.v1 import BaseModel\nclass User(BaseModel):\n    id: int\n`],
  ["a module-level alias", `import pydantic\nModel = pydantic.BaseModel\nclass User(Model):\n    id: int\n`],
];

for (const [name, source] of imports) {
  test(`a class extending BaseModel through ${name} is a model`, async () => {
    const r = await run(names, { "app/m.py": source });
    assert.deepEqual(output(r), ["User"]);
  });
}

test("a local class named BaseModel is not Pydantic's", async () => {
  const r = await run(names, { "app/m.py": `class BaseModel:\n    pass\nclass User(BaseModel):\n    id: int\n` });
  assert.deepEqual(output(r), []);
});

test("BaseModel re-exported through a workspace module is Pydantic's", async () => {
  const r = await run(names, {
    "app/compat.py": `from pydantic import BaseModel\n`,
    "app/m.py": `from app.compat import BaseModel\nclass User(BaseModel):\n    id: int\n`,
  }, { on: "app/m.py" });
  assert.deepEqual(output(r, "app/m.py"), ["User"]);
});

test("a subclass of a workspace model in another file is a model and points at its base", async () => {
  const r = await run(`return findModels(root).map((m) => [m.name, m.kind, text(m.baseModelNode?.field("name"))]);`, {
    "app/base.py": `from pydantic import BaseSettings\nclass Base(BaseSettings):\n    debug: bool = False\n`,
    "app/m.py": `from app.base import Base\nclass Settings(Base):\n    url: str\n`,
  }, { on: "app/m.py" });
  assert.deepEqual(output(r, "app/m.py"), [["Settings", "settings", "Base"]]);
});

const kinds: [string, string, unknown][] = [
  ["GenericModel", `from typing import Generic, TypeVar\nfrom pydantic.generics import GenericModel\nT = TypeVar("T")\nclass Page(GenericModel, Generic[T]):\n    items: list\n`, ["generic", true, false]],
  ["BaseSettings", `from pydantic import BaseSettings\nclass Settings(BaseSettings):\n    url: str\n`, ["settings", false, false]],
  ["a __root__ field", `from typing import List\nfrom pydantic import BaseModel\nclass Tags(BaseModel):\n    __root__: List[str]\n`, ["model", false, true]],
];

for (const [name, source, expected] of kinds) {
  test(`a model on ${name} records its kind, generic and root flags`, async () => {
    const r = await run(`const [m] = findModels(root); return [m.kind, m.generic, m.root];`, { "app/m.py": source });
    assert.deepEqual(output(r), expected);
  });
}

test("apiOf names an export through module attributes and members", async () => {
  const r = await run(`return root.findAll({ rule: { kind: "attribute" } }).map((a) => apiOf(a)).filter((a) => a && a.name !== "*").map((a) => a.module + ":" + a.name);`, {
    "app/m.py": `import pydantic\nfrom pydantic import Extra\nx = pydantic.fields.Field\ny = Extra.forbid\n`,
  });
  assert.deepEqual(output(r), ["pydantic.fields:Field", "pydantic:Extra.forbid"]);
});

test("findImports records each statement's module and its names with aliases", async () => {
  const r = await run(`return findImports(root).map((i) => [i.kind, i.module, i.names.map((n) => n.name + ">" + n.local)]);`, {
    "app/m.py": `import os\nfrom pydantic import BaseModel, Field as F\nimport pydantic.v1 as p1\n`,
  });
  assert.deepEqual(output(r), [["from", "pydantic", ["BaseModel>BaseModel", "Field>F"]], ["module", "pydantic.v1", ["pydantic.v1>p1"]]]);
});

test("findApiUses reports each use outside imports once, at its longest chain", async () => {
  const r = await run(`return findApiUses(root).map((u) => u.node.text() + "=" + u.name);`, {
    "app/m.py": `import pydantic\nfrom pydantic import Field\nclass A(pydantic.BaseModel):\n    x: pydantic.EmailStr = Field(None)\n`,
  });
  assert.deepEqual(output(r), ["pydantic.BaseModel=BaseModel", "pydantic.EmailStr=EmailStr", "Field=Field"]);
});

const values: [string, string, unknown][] = [
  ["a concatenated string", `"a" "b"`, "ab"],
  ["a raw string", `r"\\d+"`, "\\d+"],
  ["a negative number", `-3`, -3],
  ["None", `None`, null],
  ["a list of literals", `["a", 1, True]`, ["a", 1, true]],
  ["a dict of literals", `{"k": 1}`, { k: 1 }],
  ["a constant", `LIMIT`, 10],
];

for (const [name, expr, expected] of values) {
  test(`staticValue reads ${name}`, async () => {
    const r = await run(`const v = root.findAll({ rule: { kind: "assignment" } }).find((a) => a.field("left").text() === "x"); return [staticValue(v.field("right"))];`, {
      "app/m.py": `LIMIT = 10\nx = ${expr}\n`,
    });
    assert.deepEqual(output(r), [expected]);
  });
}

test("staticValue follows a constant imported from another workspace module", async () => {
  const r = await run(`const v = root.findAll({ rule: { kind: "assignment" } }).find((a) => a.field("left").text() === "x"); return staticValue(v.field("right"));`, {
    "app/consts.py": `PATTERN = "^[a-z]+$"\n`,
    "app/m.py": `from app.consts import PATTERN\nx = PATTERN\n`,
  }, { on: "app/m.py" });
  assert.deepEqual(output(r, "app/m.py"), "^[a-z]+$");
});
