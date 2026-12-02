import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

test("con*() calls record their constraints", async () => {
  const r = await run(`return findConstrainedTypes(root).map((c) => [c.kind, c.factory, c.constraints.map((k) => k.name)]);`, {
    "app/m.py": `from pydantic import constr, conlist\nName = constr(pattern="^a", min_length=1)\nTags = conlist(str, max_length=3)\n`,
  });
  assert.deepEqual(output(r), [["call", "constr", ["pattern", "min_length"]], ["call", "conlist", ["max_length"]]]);
});

test("Annotated with StringConstraints or Field constraints is a constrained type", async () => {
  const r = await run(`return findConstrainedTypes(root).map((c) => [c.kind, c.factory, text(c.itemTypeNode), c.constraints.map((k) => k.name)]);`, {
    "app/m.py": `from typing import Annotated\nfrom pydantic import Field, StringConstraints\nName = Annotated[str, StringConstraints(strip_whitespace=True, max_length=9)]\nAge = Annotated[int, Field(ge=0, description="years")]\n`,
  });
  assert.deepEqual(output(r), [["annotated", "StringConstraints", "str", ["strip_whitespace", "max_length"]], ["annotated", "Field", "int", ["ge"]]]);
});

test("TypeAdapters record their type and the name they're assigned to", async () => {
  const r = await run(`return findTypeAdapters(root).map((t) => [text(t.typeNode), text(t.nameNode)]);`, {
    "app/m.py": `from typing import List\nfrom pydantic import TypeAdapter\nIds = TypeAdapter(List[int])\nTypeAdapter(str).validate_python("x")\n`,
  });
  assert.deepEqual(output(r), [["List[int]", "Ids"], ["str", null]]);
});

test("Pydantic 2's own types are found", async () => {
  const r = await run(`return findTypeUses(root).map((u) => u.name);`, {
    "app/m.py": `import pydantic\nfrom pydantic import BaseModel, ImportString\nclass M(BaseModel):\n    hook: ImportString\n    url: pydantic.HttpUrl\n`,
  });
  assert.deepEqual(output(r), ["ImportString", "HttpUrl"]);
});

test("custom types record their hooks, and those with only Pydantic 1 hooks are deprecated", async () => {
  const r = await run(`return findCustomTypes(root).map((c) => [c.name, c.hooks, c.deprecated]);`, {
    "app/m.py": `class A:\n    @classmethod\n    def __get_pydantic_core_schema__(cls, source, handler):\n        return handler(str)\nclass B:\n    @classmethod\n    def __get_validators__(cls):\n        yield cls\n`,
  });
  assert.deepEqual(output(r), [["A", ["__get_pydantic_core_schema__"], false], ["B", ["__get_validators__"], true]]);
});

test("error uses: from_exception_data, PydanticCustomError and except ValidationError", async () => {
  const r = await run(`return findErrorUses(root).map((e) => [e.kind, text(e.valueNode), text(e.targetNode)]);`, {
    "app/m.py": `from pydantic import ValidationError\nfrom pydantic_core import PydanticCustomError\ndef f():\n    try:\n        raise PydanticCustomError("odd", "{n} is odd", {"n": 1})\n    except ValidationError as e:\n        raise ValidationError.from_exception_data("M", [])\n`,
  });
  assert.deepEqual(output(r), [["customError", `"odd"`, `"{n} is odd"`], ["catch", null, "e"], ["construct", "[]", `"M"`]]);
});
