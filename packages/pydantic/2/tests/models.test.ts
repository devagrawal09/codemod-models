import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const header = `from typing import Annotated, Any, ClassVar, Generic, List, Optional, TypeVar\nfrom pydantic import BaseModel, ConfigDict, Field, PrivateAttr, RootModel\nT = TypeVar("T")\n`;

const kinds: [string, string, unknown][] = [
  ["BaseModel", `class M(BaseModel):\n    a: int\n`, ["model", null, false]],
  ["RootModel[T]", `class M(RootModel[List[int]]):\n    pass\n`, ["root", "List[int]", false]],
  ["RootModel with a root field", `class M(RootModel):\n    root: List[str]\n`, ["root", "List[str]", false]],
  ["a generic model", `class M(BaseModel, Generic[T]):\n    a: T\n`, ["model", null, true]],
];

for (const [name, source, expected] of kinds) {
  test(`${name} records its kind, root type and genericity`, async () => {
    const r = await run(`const [m] = findModels(root); return [m.kind, text(m.rootTypeNode), m.generic];`, { "app/m.py": `${header}${source}` });
    assert.deepEqual(output(r), expected);
  });
}

const required: [string, string, boolean][] = [
  ["a plain annotation", "x: int", true],
  ["Optional without a default", "x: Optional[int]", true],
  ["Optional with None", "x: Optional[int] = None", false],
  ["Any", "x: Any", true],
  ["Field(...)", "x: int = Field(...)", true],
  ["Field without a default", `x: int = Field(description="d")`, true],
  ["Field with a default", `x: int = Field(1)`, false],
  ["default_factory", "x: List[int] = Field(default_factory=list)", false],
  ["Field in Annotated and a default", `x: Annotated[int, Field(gt=0)] = 1`, false],
  ["Field(default=) in Annotated", `x: Annotated[int, Field(default=1)]`, false],
];

for (const [name, line, expected] of required) {
  test(`a field with ${name} is ${expected ? "" : "not "}required`, async () => {
    const r = await run(`return findFields(root).map((f) => f.required);`, { "app/m.py": `${header}class M(BaseModel):\n    ${line}\n` });
    assert.deepEqual(output(r), [expected]);
  });
}

test("a field records its aliases and Annotated metadata", async () => {
  const r = await run(`const [f] = findFields(root); return [f.alias, f.validationAlias, f.serializationAlias, f.metadataNodes.map(text), text(f.fieldCallNode)];`, {
    "app/m.py": `${header}class M(BaseModel):\n    x: Annotated[str, Field(alias="X", validation_alias="in", serialization_alias="out"), "note"]\n`,
  });
  assert.deepEqual(output(r), ["X", "in", "out", [`Field(alias="X", validation_alias="in", serialization_alias="out")`, `"note"`], `Field(alias="X", validation_alias="in", serialization_alias="out")`]);
});

test("model_config, private attributes and ClassVars are not fields", async () => {
  const r = await run(`return findFields(root).map((f) => f.name);`, {
    "app/m.py": `${header}class M(BaseModel):\n    model_config = ConfigDict(frozen=True)\n    a: int\n    _cache: dict = PrivateAttr(default_factory=dict)\n    b: ClassVar[int] = 1\n`,
  });
  assert.deepEqual(output(r), ["a"]);
});

const configs: [string, string, unknown][] = [
  ["ConfigDict", `model_config = ConfigDict(frozen=True, extra="forbid")`, ["dict", true, [["frozen", true], ["extra", "forbid"]]]],
  ["a dict literal", `model_config = {"frozen": True}`, ["dict", true, [["frozen", true]]]],
  ["ConfigDict(**base)", `model_config = ConfigDict(**BASE, frozen=True)`, ["dict", false, [["frozen", true]]]],
  ["a deprecated class Config", `class Config:\n        orm_mode = True`, ["class", true, [["orm_mode", true]]]],
];

for (const [name, source, expected] of configs) {
  test(`configuration in ${name} is read`, async () => {
    const r = await run(`const [c] = findConfigs(root); return [c.kind, c.exact, c.options.map((o) => [o.name, optionValue(o)])];`, {
      "app/m.py": `${header}BASE = {}\nclass M(BaseModel):\n    a: int\n    ${source}\n`,
    });
    assert.deepEqual(output(r), expected);
  });
}

test("class keywords are a configuration of their own", async () => {
  const r = await run(`return findConfigs(root).map((c) => [c.kind, c.options.map((o) => [o.name, optionValue(o)])]);`, {
    "app/m.py": `${header}class M(BaseModel, frozen=True):\n    a: int\n`,
  });
  assert.deepEqual(output(r), [["keywords", [["frozen", true]]]]);
});
