import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const rewrite = `return root.commitEdits(replaceDeprecated(root));`;
const left = `return findDeprecated(root).filter((d) => !d.fixable).map((d) => d.api);`;
const model = `from pydantic import BaseModel\n\nclass User(BaseModel):\n    id: int\n`;

const methods: [string, string, string][] = [
  ["dict", "u.dict(exclude_none=True)", "u.model_dump(exclude_none=True)"],
  ["json", "u.json(indent=2)", "u.model_dump_json(indent=2)"],
  ["copy", "u.copy(update={'id': 2})", "u.model_copy(update={'id': 2})"],
  ["parse_obj", "User.parse_obj(data)", "User.model_validate(data)"],
  ["parse_raw", "User.parse_raw(text)", "User.model_validate_json(text)"],
  ["from_orm", "User.from_orm(row)", "User.model_validate(row, from_attributes=True)"],
  ["schema", "User.schema(by_alias=False)", "User.model_json_schema(by_alias=False)"],
  ["construct", "User.construct(id=1)", "User.model_construct(id=1)"],
  ["validate", "User.validate(data)", "User.model_validate(data)"],
  ["update_forward_refs", "User.update_forward_refs()", "User.model_rebuild()"],
  ["__fields__", "list(User.__fields__)", "list(User.model_fields)"],
  ["__fields_set__", "u.__fields_set__", "u.model_fields_set"],
];

for (const [method, before, after] of methods) {
  test(`.${method} moves to its Pydantic 2 name`, async () => {
    const r = await run(rewrite, { "app/m.py": `${model}\ndef f(u: User, data, text, row):\n    return ${before}\n` });
    assert.equal(output(r), `${model}\ndef f(u: User, data, text, row):\n    return ${after}\n`);
  });
}

test("schema_json becomes json.dumps of model_json_schema, keeping json.dumps keywords", async () => {
  const r = await run(rewrite, { "app/m.py": `${model}\nout = User.schema_json(indent=2, by_alias=False)\n` });
  assert.equal(output(r), `from pydantic import BaseModel\nimport json\n${model.slice(31)}\nout = json.dumps(User.model_json_schema(by_alias=False), indent=2)\n`);
});

test("parse_file reads the file and validates the JSON", async () => {
  const r = await run(rewrite, { "app/m.py": `${model}\nu = User.parse_file("u.json")\n` });
  assert.equal(output(r), `from pydantic import BaseModel\nfrom pathlib import Path\n${model.slice(31)}\nu = User.model_validate_json(Path("u.json").read_text())\n`);
});

test("a method whose keywords have no Pydantic 2 equivalent is left for a person", async () => {
  const r = await run(left, { "app/m.py": `${model}\ndef f(u: User):\n    return u.json(encoder=str), u.copy(include={"id"})\n` });
  assert.deepEqual(output(r), ["BaseModel.json", "BaseModel.copy"]);
});

test("a dict with the same method names is not touched", async () => {
  const r = await run(`return findDeprecated(root).length;`, { "app/m.py": `${model}\nd = {}\nd.copy()\nimport json\njson.dumps(d)\n` });
  assert.equal(output(r), 0);
});

test("a distinctive method on a receiver that can't be resolved is listed, not rewritten", async () => {
  const r = await run(left, { "app/m.py": `def load(cls_, data):\n    return cls_.parse_obj(data)\n` });
  assert.deepEqual(output(r), ["BaseModel.parse_obj"]);
});

test("@validator becomes @field_validator with @classmethod, and the old import goes", async () => {
  const r = await run(rewrite, {
    "app/m.py": `from pydantic import BaseModel, validator\n\nclass M(BaseModel):\n    a: int\n\n    @validator("a", pre=True, allow_reuse=True)\n    def check(cls, v):\n        return v\n`,
  });
  assert.equal(output(r), `from pydantic import BaseModel, field_validator\n\nclass M(BaseModel):\n    a: int\n\n    @field_validator("a", mode="before")\n    @classmethod\n    def check(cls, v):\n        return v\n`);
});

test("a validator's values and field.name become info.data and info.field_name", async () => {
  const r = await run(rewrite, {
    "app/m.py": `from pydantic import BaseModel, validator\n\nclass M(BaseModel):\n    a: int\n    b: int\n\n    @validator("b")\n    @classmethod\n    def check(cls, v, values, field):\n        if v < values["a"]:\n            raise ValueError(field.name)\n        return v\n`,
  });
  assert.equal(output(r), `from pydantic import BaseModel, field_validator\n\nclass M(BaseModel):\n    a: int\n    b: int\n\n    @field_validator("b")\n    @classmethod\n    def check(cls, v, info):\n        if v < info.data["a"]:\n            raise ValueError(info.field_name)\n        return v\n`);
});

const validatorsLeft: [string, string, string][] = [
  ["always=True", `@validator("a", always=True)\n    def check(cls, v):`, "validate_default"],
  ["each_item=True", `@validator("a", each_item=True)\n    def check(cls, v):`, "each_item"],
  ["a config parameter", `@validator("a")\n    def check(cls, v, config):\n        print(config.title)`, "info.config"],
  ["**kwargs", `@validator("a")\n    def check(cls, v, **kwargs):`, "kwargs"],
];

for (const [name, source, reason] of validatorsLeft) {
  test(`a validator with ${name} is left for a person`, async () => {
    const r = await run(`return findDeprecated(root).filter((d) => !d.fixable).map((d) => d.reason);`, {
      "app/m.py": `from pydantic import BaseModel, validator\n\nclass M(BaseModel):\n    a: int\n\n    ${source}\n        return v\n`,
    });
    assert.match((output(r) as string[])[0], new RegExp(reason));
  });
}

test("@root_validator(pre=True) becomes @model_validator(mode=\"before\")", async () => {
  const r = await run(rewrite, {
    "app/m.py": `from pydantic import BaseModel, root_validator\n\nclass M(BaseModel):\n    a: int\n\n    @root_validator(pre=True)\n    def fill(cls, values):\n        return values\n`,
  });
  assert.equal(output(r), `from pydantic import BaseModel, model_validator\n\nclass M(BaseModel):\n    a: int\n\n    @model_validator(mode="before")\n    @classmethod\n    def fill(cls, values):\n        return values\n`);
});

test("a post root validator that only reads fields becomes an after validator on self", async () => {
  const r = await run(rewrite, {
    "app/m.py": `from pydantic import BaseModel, root_validator\n\nclass M(BaseModel):\n    start: int\n    end: int\n\n    @root_validator(skip_on_failure=True)\n    def order(cls, values):\n        if values["start"] > values.get("end"):\n            raise ValueError("start after end")\n        return values\n`,
  });
  assert.equal(output(r), `from pydantic import BaseModel, model_validator\n\nclass M(BaseModel):\n    start: int\n    end: int\n\n    @model_validator(mode="after")\n    def order(self):\n        if self.start > self.end:\n            raise ValueError("start after end")\n        return self\n`);
});

test("a post root validator that writes to values is left for a person", async () => {
  const r = await run(left, {
    "app/m.py": `from pydantic import BaseModel, root_validator\n\nclass M(BaseModel):\n    a: int\n\n    @root_validator(skip_on_failure=True)\n    def fill(cls, values):\n        values["a"] = 1\n        return values\n`,
  });
  assert.deepEqual(output(r), ["root_validator"]);
});

test("class Config becomes model_config, renaming Pydantic 1 keys and Extra members", async () => {
  const r = await run(rewrite, {
    "app/m.py": `from pydantic import BaseModel, Extra\n\nclass M(BaseModel):\n    a: int\n\n    class Config:\n        orm_mode = True\n        extra = Extra.forbid\n        allow_mutation = False\n`,
  });
  assert.equal(output(r), `from pydantic import BaseModel, ConfigDict\n\nclass M(BaseModel):\n    a: int\n\n    model_config = ConfigDict(from_attributes=True, extra="forbid", frozen=True)\n`);
});

test("a settings model's Config becomes SettingsConfigDict", async () => {
  const r = await run(rewrite, {
    "requirements.txt": "pydantic==2.9.2\npydantic-settings==2.5.2\n",
    "app/s.py": `from pydantic_settings import BaseSettings\n\nclass S(BaseSettings):\n    url: str\n\n    class Config:\n        env_prefix = "APP_"\n`,
  });
  assert.equal(output(r, "app/s.py"), `from pydantic_settings import BaseSettings\nfrom pydantic_settings import SettingsConfigDict\n\nclass S(BaseSettings):\n    url: str\n\n    model_config = SettingsConfigDict(env_prefix="APP_")\n`);
});

test("a Config with a schema_extra method is left for a person", async () => {
  const r = await run(left, {
    "app/m.py": `from pydantic import BaseModel\n\nclass M(BaseModel):\n    a: int\n\n    class Config:\n        @staticmethod\n        def schema_extra(schema, model):\n            schema["x"] = 1\n`,
  });
  assert.deepEqual(output(r), ["Config"]);
});

test("Extra in class keywords becomes a string", async () => {
  const r = await run(rewrite, { "app/m.py": `from pydantic import BaseModel, Extra\n\nclass M(BaseModel, extra=Extra.allow):\n    a: int\n` });
  assert.equal(output(r), `from pydantic import BaseModel\n\nclass M(BaseModel, extra="allow"):\n    a: int\n`);
});

const fieldKeywords: [string, string, string][] = [
  ["min_items", `Field(min_items=1)`, `Field(min_length=1)`],
  ["regex", `Field(regex="^a")`, `Field(pattern="^a")`],
  ["allow_mutation=False", `Field(1, allow_mutation=False)`, `Field(1, frozen=True)`],
  ["extra keywords", `Field(1, example=2, description="d")`, `Field(1, json_schema_extra={"example": 2}, description="d")`],
  ["extra keywords next to json_schema_extra", `Field(1, example=2, json_schema_extra={"a": 1})`, `Field(1, json_schema_extra={"a": 1, "example": 2})`],
];

for (const [name, before, after] of fieldKeywords) {
  test(`Field(${name}) moves to Pydantic 2's keyword`, async () => {
    const r = await run(rewrite, { "app/m.py": `from typing import List\nfrom pydantic import BaseModel, Field\n\nclass M(BaseModel):\n    a: List[int] = ${before}\n` });
    assert.equal(output(r), `from typing import List\nfrom pydantic import BaseModel, Field\n\nclass M(BaseModel):\n    a: List[int] = ${after}\n`);
  });
}

const tools: [string, string, string][] = [
  ["parse_obj_as", "parse_obj_as(List[int], data)", "TypeAdapter(List[int]).validate_python(data)"],
  ["parse_raw_as", "parse_raw_as(List[int], data)", "TypeAdapter(List[int]).validate_json(data)"],
  ["schema_of", "schema_of(List[int])", "TypeAdapter(List[int]).json_schema()"],
];

for (const [name, before, after] of tools) {
  test(`${name} becomes a TypeAdapter call`, async () => {
    const r = await run(rewrite, { "app/m.py": `from typing import List\nfrom pydantic import ${name}\n\nx = ${before}\n` });
    assert.equal(output(r), `from typing import List\nfrom pydantic import TypeAdapter\n\nx = ${after}\n`);
  });
}

test("validate_arguments becomes validate_call", async () => {
  const r = await run(rewrite, { "app/m.py": `from pydantic import validate_arguments\n\n@validate_arguments\ndef f(a: int):\n    return a\n` });
  assert.equal(output(r), `from pydantic import validate_call\n\n@validate_call\ndef f(a: int):\n    return a\n`);
});

test("pydantic_encoder becomes pydantic_core's to_jsonable_python", async () => {
  const r = await run(rewrite, { "app/m.py": `import json\nfrom pydantic.json import pydantic_encoder\n\nout = json.dumps({}, default=pydantic_encoder)\n` });
  assert.equal(output(r), `import json\nfrom pydantic_core import to_jsonable_python\n\nout = json.dumps({}, default=to_jsonable_python)\n`);
});

test("a custom type with __get_validators__ is left for a person", async () => {
  const r = await run(left, { "app/m.py": `class Cents(int):\n    @classmethod\n    def __get_validators__(cls):\n        yield cls\n` });
  assert.deepEqual(output(r), ["__get_validators__"]);
});

test("pydantic.v1 code is not Pydantic 2's and is left alone", async () => {
  const r = await run(`return findDeprecated(root).length;`, { "app/m.py": `from pydantic.v1 import BaseModel, validator\n\nclass M(BaseModel):\n    a: int\n\n    @validator("a")\n    def check(cls, v):\n        return v\n\nM(a=1).dict()\n` });
  assert.equal(output(r), 0);
});

test("validator and root_validator both give way to their replacements in the import", async () => {
  const before = `from pydantic import BaseModel, root_validator, validator\n\nclass User(BaseModel):\n    name: str\n\n    @validator("name")\n    def strip(cls, v):\n        return v.strip()\n\n    @root_validator(pre=True)\n    def fill(cls, values):\n        return values\n`;
  const r = await run(rewrite, { "app/m.py": before });
  assert.equal(output(r), `from pydantic import BaseModel, field_validator, model_validator\n\nclass User(BaseModel):\n    name: str\n\n    @field_validator("name")\n    @classmethod\n    def strip(cls, v):\n        return v.strip()\n\n    @model_validator(mode="before")\n    @classmethod\n    def fill(cls, values):\n        return values\n`);
});

test("finding before replacing in the same file keeps the replacements' own names", async () => {
  const before = `from pydantic import BaseModel, validator\n\nclass User(BaseModel):\n    name: str\n\n    @validator("name")\n    def strip(cls, v):\n        return v.strip()\n`;
  const r = await run(`findDeprecated(root);\n  return root.commitEdits(replaceDeprecated(root));`, { "app/m.py": before });
  assert.match(output(r) as string, /^from pydantic import BaseModel, field_validator\n[\s\S]*@field_validator\("name"\)/);
});
