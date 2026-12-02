import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const header = `from typing import Any, ClassVar, List, Optional, Union\nfrom pydantic import BaseModel, Field, Extra, validator\n`;

const required: [string, string, boolean][] = [
  ["a plain annotation", "x: int", true],
  ["Optional without a default", "x: Optional[int]", false],
  ["Union with None", "x: Union[int, None]", false],
  ["X | None", "x: int | None", false],
  ["Any", "x: Any", false],
  ["a default", "x: int = 1", false],
  ["an Ellipsis default", "x: Optional[int] = ...", true],
  ["Field(...)", "x: Optional[int] = Field(...)", true],
  ["Field without a default on an Optional", `x: Optional[int] = Field(description="d")`, false],
  ["Field without a default", `x: int = Field(description="d")`, true],
  ["default_factory", "x: List[int] = Field(default_factory=list)", false],
  ["a quoted Optional", `x: "Optional[int]"`, false],
];

for (const [name, line, expected] of required) {
  test(`a field with ${name} is ${expected ? "" : "not "}required`, async () => {
    const r = await run(`return findFields(root).map((f) => f.required);`, { "app/m.py": `${header}class M(BaseModel):\n    ${line}\n` });
    assert.deepEqual(output(r), [expected]);
  });
}

test("a field records its annotation, value, Field call, default and alias", async () => {
  const r = await run(`const [f] = findFields(root); return [f.name, text(f.annotationNode), text(f.fieldCallNode), text(f.defaultNode), f.alias];`, {
    "app/m.py": `${header}class M(BaseModel):\n    first_name: str = Field("x", alias="firstName")\n`,
  });
  assert.deepEqual(output(r), ["first_name", "str", `Field("x", alias="firstName")`, `"x"`, "firstName"]);
});

test("an un-annotated assignment of a value is a field marked as not annotated", async () => {
  const r = await run(`return findFields(root).map((f) => [f.name, f.annotated]);`, {
    "app/m.py": `${header}class M(BaseModel):\n    count = 5\n    check = validator("count", allow_reuse=True)(lambda v: v)\n    fn = lambda self: 1\n`,
  });
  assert.deepEqual(output(r), [["count", false]]);
});

test("ClassVars, underscore names, methods and nested classes are not fields", async () => {
  const r = await run(`return findFields(root).map((f) => f.name);`, {
    "app/m.py": `${header}class M(BaseModel):\n    a: int\n    b: ClassVar[int] = 1\n    _c: int = 2\n    def d(self):\n        pass\n    class Config:\n        orm_mode = True\n`,
  });
  assert.deepEqual(output(r), ["a"]);
});

test("fieldOf finds the field a node inside it belongs to", async () => {
  const r = await run(`const n = root.find({ rule: { kind: "integer" } }); return fieldOf(n)?.name;`, {
    "app/m.py": `${header}class M(BaseModel):\n    a: str\n    b: int = 3\n`,
  });
  assert.equal(output(r), "b");
});

test("modelOf finds the model a node sits in, and the model a name refers to", async () => {
  const r = await run(`return [modelOf(root.find({ rule: { kind: "integer" } }))?.name, modelOf(root.findAll({ rule: { kind: "identifier" } }).filter((i) => i.text() === "M").pop())?.name];`, {
    "app/m.py": `${header}class M(BaseModel):\n    b: int = 3\nx = M\n`,
  });
  assert.deepEqual(output(r), ["M", "M"]);
});

test("a Config class records its options with literal values, and Extra members by name", async () => {
  const r = await run(`return findConfigs(root).map((c) => [c.kind, c.options.map((o) => [o.name, optionValue(o)])]);`, {
    "app/m.py": `${header}class M(BaseModel):\n    a: int\n    class Config:\n        orm_mode = True\n        extra = Extra.forbid\n        title = "Thing"\n`,
  });
  assert.deepEqual(output(r), [["class", [["orm_mode", true], ["extra", "forbid"], ["title", "Thing"]]]]);
});

test("class keywords are a Config of their own", async () => {
  const r = await run(`return findConfigs(root).map((c) => [c.kind, c.options.map((o) => [o.name, optionValue(o)])]);`, {
    "app/m.py": `${header}class M(BaseModel, extra=Extra.allow, frozen=True):\n    a: int\n`,
  });
  assert.deepEqual(output(r), [["keywords", [["extra", "allow"], ["frozen", true]]]]);
});

test("a Config method is an option of kind method, and Config's bases are recorded", async () => {
  const r = await run(`const [c] = findConfigs(root); return [c.baseNodes.map(text), c.options.map((o) => [o.name, o.kind])];`, {
    "app/m.py": `${header}class Base(BaseModel):\n    class Config:\n        orm_mode = True\nclass M(Base):\n    a: int\n    class Config(Base.Config):\n        @staticmethod\n        def schema_extra(schema, model):\n            schema["x"] = 1\n`,
  });
  assert.deepEqual(output(r), [[], [["orm_mode", "value"]]]);
});

test("a Config that extends another model's Config records that base", async () => {
  const r = await run(`return findConfigs(root).map((c) => [c.baseNodes.map(text), c.options.map((o) => [o.name, o.kind])]);`, {
    "app/m.py": `${header}class Base(BaseModel):\n    a: int\nclass M(Base):\n    class Config(Base.Config):\n        @staticmethod\n        def schema_extra(schema, model):\n            schema["x"] = 1\n`,
  });
  assert.deepEqual(output(r), [[["Base.Config"], [["schema_extra", "method"]]]]);
});

const dataclassImports: [string, string][] = [
  ["the dataclass import", `from pydantic.dataclasses import dataclass\n@dataclass\nclass P:\n    x: int\n`],
  ["the dataclasses module", `from pydantic import dataclasses\n@dataclasses.dataclass(config=Cfg)\nclass P:\n    x: int\n`],
  ["the pydantic module", `import pydantic\n@pydantic.dataclasses.dataclass\nclass P:\n    x: int\n`],
];

for (const [name, source] of dataclassImports) {
  test(`a class decorated with Pydantic's dataclass through ${name} is a dataclass`, async () => {
    const r = await run(`return findDataclasses(root).map((d) => d.name);`, { "app/m.py": source });
    assert.deepEqual(output(r), ["P"]);
  });
}

test("a class decorated with the standard library's dataclass is not Pydantic's", async () => {
  const r = await run(`return findDataclasses(root).map((d) => d.name);`, { "app/m.py": `from dataclasses import dataclass\n@dataclass\nclass P:\n    x: int\n` });
  assert.deepEqual(output(r), []);
});

test("the dataclass decorator's config is recorded", async () => {
  const r = await run(`return findDataclasses(root).map((d) => text(d.configNode));`, { "app/m.py": `from pydantic.dataclasses import dataclass\n@dataclass(config=Cfg)\nclass P:\n    x: int\n` });
  assert.deepEqual(output(r), ["Cfg"]);
});
