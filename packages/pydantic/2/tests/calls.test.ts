import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const header = `from pydantic import BaseModel\nclass User(BaseModel):\n    id: int\n`;

test("the Pydantic 2 model API is read on classes and instances, deprecated names marked", async () => {
  const r = await run(`return findModelCalls(root).map((c) => [c.method, c.receiver, c.deprecated]);`, {
    "app/m.py": `${header}u = User.model_validate({"id": 1})\nu.model_dump(mode="json")\nu.dict()\nUser.model_json_schema()\n`,
  });
  assert.deepEqual(output(r), [["model_validate", "class", false], ["model_dump", "instance", false], ["dict", "instance", true], ["model_json_schema", "class", false]]);
});

test("a value typed as the model is an instance", async () => {
  const r = await run(`return findModelCalls(root).map((c) => [c.node.text(), c.receiver]);`, {
    "app/m.py": `${header}def f(u: User | None):\n    return u.model_dump_json() if u else ""\n`,
  });
  assert.deepEqual(output(r), [["u.model_dump_json()", "instance"]]);
});

test("model_* on a receiver that can't be resolved is unresolved", async () => {
  const r = await run(`return findUnresolvedModelCalls(root).map((c) => c.method);`, { "app/m.py": `def f(m):\n    return m.model_validate({})\n` });
  assert.deepEqual(output(r), ["model_validate"]);
});
