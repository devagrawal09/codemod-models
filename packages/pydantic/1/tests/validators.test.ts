import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const header = `from pydantic import BaseModel, validator, root_validator\nfrom pydantic.dataclasses import dataclass\n`;

const flags: [string, string, Record<string, unknown>][] = [
  ["pre", `@validator("a", pre=True)`, { pre: true }],
  ["always", `@validator("a", always=True)`, { always: true }],
  ["each_item", `@validator("a", each_item=True)`, { eachItem: true }],
  ["check_fields=False", `@validator("a", check_fields=False)`, { checkFields: false }],
  ["allow_reuse", `@validator("a", allow_reuse=True)`, { allowReuse: true }],
];

for (const [name, decorator, expected] of flags) {
  test(`a field validator records ${name}`, async () => {
    const keys = Object.keys(expected);
    const r = await run(`const [v] = findValidators(root); return Object.fromEntries(${JSON.stringify(keys)}.map((k) => [k, v[k]]));`, {
      "app/m.py": `${header}class M(BaseModel):\n    a: int\n    ${decorator}\n    def check(cls, v):\n        return v\n`,
    });
    assert.deepEqual(output(r), expected);
  });
}

test("a field validator records its fields, name and parameters", async () => {
  const r = await run(`return findValidators(root).map((v) => [v.kind, v.name, v.fields, v.parameters]);`, {
    "app/m.py": `${header}class M(BaseModel):\n    a: int\n    b: int\n    @validator("a", "b")\n    def check(cls, v, values, field, config):\n        return v\n`,
  });
  assert.deepEqual(output(r), [["field", "check", ["a", "b"], ["cls", "v", "values", "field", "config"]]]);
});

const roots: [string, string, unknown][] = [
  ["bare", `@root_validator`, [false, false]],
  ["pre", `@root_validator(pre=True)`, [true, false]],
  ["skip_on_failure", `@root_validator(skip_on_failure=True)`, [false, true]],
];

for (const [name, decorator, expected] of roots) {
  test(`a ${name} root validator records pre and skip_on_failure`, async () => {
    const r = await run(`return findValidators(root).map((v) => [v.kind, [v.pre, v.skipOnFailure]]);`, {
      "app/m.py": `${header}class M(BaseModel):\n    a: int\n    ${decorator}\n    def check(cls, values):\n        return values\n`,
    });
    assert.deepEqual(output(r), [["root", expected]]);
  });
}

test("a reused validator assigned in the class body is a validator", async () => {
  const r = await run(`return findValidators(root).map((v) => [v.name, v.fields, v.allowReuse, text(v.functionNode)]);`, {
    "app/m.py": `${header}def strip(v):\n    return v.strip()\nclass M(BaseModel):\n    a: str\n    _strip = validator("a", allow_reuse=True)(strip)\n`,
  });
  assert.deepEqual(output(r), [["_strip", ["a"], true, "strip"]]);
});

test("other decorators on a validator are kept apart", async () => {
  const r = await run(`return findValidators(root).map((v) => v.otherDecoratorNodes.map(text));`, {
    "app/m.py": `${header}class M(BaseModel):\n    a: int\n    @validator("a")\n    @classmethod\n    def check(cls, v):\n        return v\n`,
  });
  assert.deepEqual(output(r), [["@classmethod"]]);
});

test("a validator with a keyword the reader doesn't know is dynamic", async () => {
  const r = await run(`return findValidators(root).map((v) => v.dynamic);`, {
    "app/m.py": `${header}FLAG = True\nclass M(BaseModel):\n    a: int\n    @validator("a", pre=FLAG)\n    def check(cls, v):\n        return v\n`,
  });
  assert.deepEqual(output(r), [true]);
});

test("validators on a Pydantic dataclass are read", async () => {
  const r = await run(`return findValidators(root).map((v) => [v.name, text(v.modelNode.field("name"))]);`, {
    "app/m.py": `${header}@dataclass\nclass P:\n    a: int\n    @validator("a")\n    def check(cls, v):\n        return v\n`,
  });
  assert.deepEqual(output(r), [["check", "P"]]);
});
