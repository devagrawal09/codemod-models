import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const header = `from pydantic import BaseModel\nclass User(BaseModel):\n    id: int\n`;
const calls = `return findModelCalls(root).map((c) => [c.node.text(), c.method, c.receiver]);`;

const receivers: [string, string, unknown][] = [
  ["the model class", `User.parse_obj({"id": 1})`, [[`User.parse_obj({"id": 1})`, "parse_obj", "class"]]],
  ["an instance the model makes", `User(id=1).dict()`, [["User(id=1).dict()", "dict", "instance"]]],
  ["an instance a classmethod returns", `User.parse_obj({}).json()`, [["User.parse_obj({}).json()", "json", "instance"], ["User.parse_obj({})", "parse_obj", "class"]]],
  ["a variable holding an instance", `u = User(id=1)\nu.copy()`, [["u.copy()", "copy", "instance"]]],
  ["a parameter typed as the model", `def f(u: User):\n    return u.dict()`, [["u.dict()", "dict", "instance"]]],
  ["an Optional parameter", `from typing import Optional\ndef f(u: Optional[User]):\n    return u.dict() if u else None`, [["u.dict()", "dict", "instance"]]],
  ["a parameter typed as the class", `from typing import Type\ndef f(m: Type[User]):\n    return m.schema()`, [["m.schema()", "schema", "class"]]],
];

for (const [name, source, expected] of receivers) {
  test(`the model API on ${name} is a model call`, async () => {
    const r = await run(calls, { "app/m.py": `${header}${source}\n` });
    assert.deepEqual(output(r), expected);
  });
}

test("self and cls inside a model are the instance and the class", async () => {
  const r = await run(calls, {
    "app/m.py": `${header}    def out(self):\n        return self.dict()\n    @classmethod\n    def make(cls, d):\n        return cls.parse_obj(d)\n`,
  });
  assert.deepEqual(output(r), [["self.dict()", "dict", "instance"], ["cls.parse_obj(d)", "parse_obj", "class"]]);
});

test("a model imported from another workspace module is resolved through its type", async () => {
  const r = await run(calls, {
    "app/models.py": header,
    "app/service.py": `from app.models import User\ndef load(u: User):\n    return u.dict(exclude_unset=True)\n`,
  }, { on: "app/service.py" });
  assert.deepEqual(output(r, "app/service.py"), [["u.dict(exclude_unset=True)", "dict", "instance"]]);
});

test("an attribute read without a call is recorded as not called", async () => {
  const r = await run(`return findModelCalls(root).map((c) => [c.node.text(), c.called]);`, { "app/m.py": `${header}names = list(User.__fields__)\n` });
  assert.deepEqual(output(r), [["User.__fields__", false]]);
});

test("the same method names on other values are not model calls", async () => {
  const r = await run(calls, { "app/m.py": `${header}d = {"a": 1}\nd.copy()\nimport json\njson.dumps(d)\n` });
  assert.deepEqual(output(r), []);
});

test("a distinctive method on a receiver that can't be shown to be a model is unresolved", async () => {
  const r = await run(`return [findModelCalls(root).length, findUnresolvedModelCalls(root).map((c) => c.method)];`, {
    "app/m.py": `${header}def f(m):\n    return m.parse_obj({}), m.dict()\n`,
  });
  assert.deepEqual(output(r), [0, ["parse_obj"]]);
});

test("findCalls lists calls of Pydantic functions, filtered by name", async () => {
  const r = await run(`return findCalls(root, ["parse_obj_as", "create_model"]).map((c) => c.name);`, {
    "app/m.py": `from typing import List\nfrom pydantic import parse_obj_as, create_model, Field\nx = parse_obj_as(List[int], ["1"])\nM = create_model("M", a=(int, Field(1)))\n`,
  });
  assert.deepEqual(output(r), ["parse_obj_as", "create_model"]);
});
