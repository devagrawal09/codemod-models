import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const header = `from typing import Annotated\nfrom pydantic import AfterValidator, BaseModel, computed_field, field_serializer, field_validator, model_serializer, model_validator, validator, root_validator\n`;
const read = `return findValidators(root).map((v) => [v.api, v.kind, v.mode, v.fields, v.deprecated]);`;

const decorators: [string, string, unknown][] = [
  ["field_validator", `@field_validator("a", "b")\n    @classmethod\n    def check(cls, v, info):`, ["field_validator", "field", "after", ["a", "b"], false]],
  ["field_validator(mode=\"wrap\")", `@field_validator("a", mode="wrap")\n    @classmethod\n    def check(cls, v, handler):`, ["field_validator", "field", "wrap", ["a"], false]],
  ["model_validator(mode=\"before\")", `@model_validator(mode="before")\n    @classmethod\n    def check(cls, data):`, ["model_validator", "model", "before", [], false]],
  ["the deprecated validator(pre=True)", `@validator("a", pre=True)\n    def check(cls, v):`, ["validator", "field", "before", ["a"], true]],
  ["the deprecated root_validator", `@root_validator(skip_on_failure=True)\n    def check(cls, values):`, ["root_validator", "model", "after", [], true]],
];

for (const [name, source, expected] of decorators) {
  test(`${name} is read as a validator`, async () => {
    const r = await run(read, { "app/m.py": `${header}class M(BaseModel):\n    a: int\n    b: int\n    ${source}\n        return v\n` });
    assert.deepEqual(output(r), [expected]);
  });
}

test("a validator records whether @classmethod is stacked on it", async () => {
  const r = await run(`return findValidators(root).map((v) => v.classmethod);`, {
    "app/m.py": `${header}class M(BaseModel):\n    a: int\n    @field_validator("a")\n    @classmethod\n    def one(cls, v):\n        return v\n    @validator("a")\n    def two(cls, v):\n        return v\n`,
  });
  assert.deepEqual(output(r), [true, false]);
});

test("a mode that isn't a literal makes the validator dynamic", async () => {
  const r = await run(`return findValidators(root).map((v) => [v.mode, v.dynamic]);`, {
    "app/m.py": `${header}MODE = pick()\nclass M(BaseModel):\n    a: int\n    @field_validator("a", mode=MODE)\n    @classmethod\n    def check(cls, v):\n        return v\n`,
  });
  assert.deepEqual(output(r), [[null, true]]);
});

test("validators in Annotated metadata are read with their mode and function", async () => {
  const r = await run(`return findAnnotatedValidators(root).map((v) => [v.mode, text(v.functionNode)]);`, {
    "app/m.py": `${header}Name = Annotated[str, AfterValidator(str.strip)]\n`,
  });
  assert.deepEqual(output(r), [["after", "str.strip"]]);
});

test("field and model serializers are read with their fields, mode and when_used", async () => {
  const r = await run(`return findSerializers(root).map((s) => [s.kind, s.name, s.fields, s.mode, s.whenUsed]);`, {
    "app/m.py": `${header}class M(BaseModel):\n    a: int\n    @field_serializer("a", when_used="json")\n    def ser(self, v):\n        return str(v)\n    @model_serializer(mode="wrap")\n    def whole(self, handler):\n        return handler(self)\n`,
  });
  assert.deepEqual(output(r), [["field", "ser", ["a"], "plain", "json"], ["model", "whole", [], "wrap", "always"]]);
});

test("computed fields are read with their return type", async () => {
  const r = await run(`return findComputedFields(root).map((c) => [c.name, text(c.returnTypeNode), c.property]);`, {
    "app/m.py": `${header}class M(BaseModel):\n    a: int\n    @computed_field\n    @property\n    def double(self) -> int:\n        return self.a * 2\n`,
  });
  assert.deepEqual(output(r), [["double", "int", true]]);
});
