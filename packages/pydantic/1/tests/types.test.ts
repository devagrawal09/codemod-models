import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

test("constrained factory calls record their constraints", async () => {
  const r = await run(`return findConstrainedTypes(root).map((c) => [c.kind, c.factory, c.constraints.map((k) => k.name)]);`, {
    "app/m.py": `from pydantic import constr, conint\nName = constr(regex=r"^\\w+$", strip_whitespace=True, min_length=3)\nPk = conint(gt=0)\n`,
  });
  assert.deepEqual(output(r), [["call", "constr", ["regex", "strip_whitespace", "min_length"]], ["call", "conint", ["gt"]]]);
});

test("conlist records its item type apart from its constraints", async () => {
  const r = await run(`return findConstrainedTypes(root).map((c) => [text(c.itemTypeNode), c.constraints.map((k) => k.name)]);`, {
    "app/m.py": `from pydantic import conlist\nTags = conlist(str, min_items=1, unique_items=True)\n`,
  });
  assert.deepEqual(output(r), [["str", ["min_items", "unique_items"]]]);
});

test("a subclass of a Constrained class records its class attributes as constraints", async () => {
  const r = await run(`return findConstrainedTypes(root).map((c) => [c.kind, c.factory, c.constraints.map((k) => k.name + "=" + k.valueNode.text())]);`, {
    "app/m.py": `from pydantic import ConstrainedStr\nclass Slug(ConstrainedStr):\n    regex = "^[a-z-]+$"\n    max_length = 40\n`,
  });
  assert.deepEqual(output(r), [["class", "ConstrainedStr", [`regex="^[a-z-]+$"`, "max_length=40"]]]);
});

test("uses of Pydantic's own types are found through any import form", async () => {
  const r = await run(`return findTypeUses(root).map((u) => u.name);`, {
    "app/m.py": `import pydantic\nfrom pydantic.networks import EmailStr\nfrom pydantic import BaseModel\nclass M(BaseModel):\n    email: EmailStr\n    site: pydantic.HttpUrl\n    secret: pydantic.types.SecretStr\n`,
  });
  assert.deepEqual(output(r), ["EmailStr", "HttpUrl", "SecretStr"]);
});

test("a class with __get_validators__ or __modify_schema__ is a custom type", async () => {
  const r = await run(`return findCustomTypes(root).map((c) => [c.name, c.hooks]);`, {
    "app/m.py": `class Cents(int):\n    @classmethod\n    def __get_validators__(cls):\n        yield cls.check\n    @classmethod\n    def __modify_schema__(cls, schema):\n        schema["type"] = "integer"\nclass Plain:\n    pass\n`,
  });
  assert.deepEqual(output(r), [["Cents", ["__get_validators__", "__modify_schema__"]]]);
});

test("a ValidationError built from ErrorWrappers is a construct and a wrapper", async () => {
  const r = await run(`return findErrorUses(root).map((e) => [e.kind, text(e.valueNode), text(e.targetNode)]);`, {
    "app/m.py": `from pydantic.error_wrappers import ErrorWrapper, ValidationError\nfrom pydantic import BaseModel\nclass M(BaseModel):\n    a: int\ndef fail():\n    raise ValidationError([ErrorWrapper(ValueError("bad"), loc="a")], model=M)\n`,
  });
  assert.deepEqual(output(r), [
    ["construct", `[ErrorWrapper(ValueError("bad"), loc="a")]`, "M"],
    ["wrapper", `ValueError("bad")`, `"a"`],
  ]);
});

test("a subclass of a Pydantic error class records its code and message template", async () => {
  const r = await run(`return findErrorUses(root).map((e) => [e.kind, text(e.valueNode), text(e.codeNode), text(e.messageTemplateNode)]);`, {
    "app/m.py": `from pydantic.errors import PydanticValueError\nclass NotFound(PydanticValueError):\n    code = "not_found"\n    msg_template = "{msg}"\n`,
  });
  assert.deepEqual(output(r), [["errorClass", "PydanticValueError", `"not_found"`, `"{msg}"`]]);
});

test("except ValidationError is a catch with its bound name", async () => {
  const r = await run(`return findErrorUses(root).map((e) => [e.kind, text(e.targetNode)]);`, {
    "app/m.py": `import pydantic\ntry:\n    pass\nexcept (KeyError, pydantic.ValidationError) as e:\n    print(e.errors())\n`,
  });
  assert.deepEqual(output(r), [["catch", "e"]]);
});
