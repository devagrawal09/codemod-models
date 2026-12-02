import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const imports: [string, string][] = [
  ["a named import", `from pydantic import BaseModel\nclass User(BaseModel):\n    id: int\n`],
  ["an alias", `from pydantic import BaseModel as Base\nclass User(Base):\n    id: int\n`],
  ["the module", `import pydantic\nclass User(pydantic.BaseModel):\n    id: int\n`],
  ["a module alias", `import pydantic as pd\nclass User(pd.BaseModel):\n    id: int\n`],
  ["a submodule", `from pydantic.main import BaseModel\nclass User(BaseModel):\n    id: int\n`],
  ["pydantic_settings", `from pydantic_settings import BaseSettings\nclass User(BaseSettings):\n    id: int\n`],
  ["a module-level alias", `import pydantic\nModel = pydantic.BaseModel\nclass User(Model):\n    id: int\n`],
];

for (const [name, source] of imports) {
  test(`a model whose base comes through ${name} is recognized`, async () => {
    const r = await run(`return findModels(root).map((m) => m.name);`, { "app/m.py": source });
    assert.deepEqual(output(r), ["User"]);
  });
}

test("pydantic.v1's BaseModel is Pydantic 1's, not a Pydantic 2 model", async () => {
  const r = await run(`return findModels(root).map((m) => m.name);`, {
    "app/m.py": `from pydantic.v1 import BaseModel\nimport pydantic.v1 as p1\nclass A(BaseModel):\n    id: int\nclass B(p1.BaseModel):\n    id: int\n`,
  });
  assert.deepEqual(output(r), []);
});

test("a local class named BaseModel is not Pydantic's", async () => {
  const r = await run(`return findModels(root).map((m) => m.name);`, { "app/m.py": `class BaseModel:\n    pass\nclass User(BaseModel):\n    id: int\n` });
  assert.deepEqual(output(r), []);
});

test("a subclass of a workspace model in another file is a model with that base", async () => {
  const r = await run(`return findModels(root).map((m) => [m.name, text(m.baseModelNode?.field("name"))]);`, {
    "app/base.py": `from pydantic import BaseModel\nclass Base(BaseModel):\n    pass\n`,
    "app/user.py": `from app.base import Base\nclass User(Base):\n    id: int\n`,
  }, { on: "app/user.py" });
  assert.deepEqual(output(r, "app/user.py"), [["User", "Base"]]);
});

test("pydantic_core's exports are recognized", async () => {
  const r = await run(`return findApiUses(root).map((u) => [u.module, u.name]);`, {
    "app/m.py": `from pydantic_core import PydanticCustomError, core_schema\nE = PydanticCustomError\nS = core_schema.str_schema\n`,
  });
  assert.deepEqual(output(r), [["pydantic_core", "PydanticCustomError"], ["pydantic_core.core_schema", "str_schema"]]);
});
