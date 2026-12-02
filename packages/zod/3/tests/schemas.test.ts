import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const texts = `return findSchemas(root).map((s) => s.node.text());`;

// ---- Recognizing Zod ---------------------------------------------------------

const imports: [string, string][] = [
  ["the z export", `import { z } from "zod";\nexport const A = z.string();`],
  ["an aliased z", `import { z as zod } from "zod";\nexport const A = zod.string();`],
  ["a namespace import", `import * as z from "zod";\nexport const A = z.string();`],
  ["the default import", `import z from "zod";\nexport const A = z.string();`],
  ["a named factory", `import { string as text } from "zod";\nexport const A = text();`],
  ["require", `const { z } = require("zod");\nexports.A = z.string();`],
];

for (const [name, source] of imports) {
  test(`a factory reached through ${name} is a schema`, async () => {
    const r = await run(texts, { "a.ts": `${source}\n` });
    assert.equal((output(r) as string[]).length, 1);
  });
}

test("a local function named like a factory is not a schema", async () => {
  const r = await run(texts, { "a.ts": `const z = { string: () => "" };\nexport const A = z.string();\n` });
  assert.deepEqual(output(r), []);
});

test("a factory re-exported through a workspace barrel is a schema", async () => {
  const r = await run(texts, {
    "lib/zod.ts": `export { z } from "zod";\n`,
    "a.ts": `import { z } from "./lib/zod";\nexport const A = z.string();\n`,
  }, { on: "a.ts" });
  assert.deepEqual(output(r, "a.ts"), ["z.string()"]);
});

// ---- Schema records ----------------------------------------------------------

test("a chain records its factory and its methods in call order", async () => {
  const r = await run(`const [s] = findSchemas(root); return [s.type, s.methods.map((m) => m.name), s.argumentNodes.length];`, {
    "a.ts": `import { z } from "zod";\nexport const Age = z.number({ invalid_type_error: "x" }).int().min(0).optional();\n`,
  });
  assert.deepEqual(output(r), ["number", ["int", "min", "optional"], 1]);
});

test("coerce factories are named with their namespace", async () => {
  const r = await run(`return findSchemas(root).map((s) => s.type);`, {
    "a.ts": `import { z } from "zod";\nexport const N = z.coerce.number();\n`,
  });
  assert.deepEqual(output(r), ["coerce.number"]);
});

test("optional and nullable come from methods, wrapper factories and o-shorthands", async () => {
  const r = await run(`return findSchemas(root).map((s) => [s.node.text(), s.optional, s.nullable]);`, {
    "a.ts": `import { z } from "zod";
export const A = z.string().nullish();
export const B = z.optional(z.number());
export const C = z.ostring();
export const D = z.string().nullable();
`,
  });
  assert.deepEqual(output(r), [
    ["z.string().nullish()", true, true],
    ["z.optional(z.number())", true, false],
    ["z.number()", false, false],
    ["z.ostring()", true, false],
    ["z.string().nullable()", false, true],
  ]);
});

test("wrapper factories and z.lazy expose the schema they wrap", async () => {
  const r = await run(`return findSchemas(root).filter((s) => s.innerNode).map((s) => [s.type, s.innerNode.text()]);`, {
    "a.ts": `import { z } from "zod";\nexport const A = z.optional(z.string());\nexport const B = z.lazy(() => z.array(z.number()));\n`,
  });
  assert.deepEqual(output(r), [["optional", "z.string()"], ["lazy", "z.array(z.number())"]]);
});

test("a name holding a schema resolves to it, across files", async () => {
  const r = await run(`const name = root.find("Email"); return schemaOf(name).node.text();`, {
    "schemas.ts": `import { z } from "zod";\nexport const Email = z.string().email();\n`,
    "a.ts": `import { Email } from "./schemas";\nexport const check = (v: unknown) => Email;\n`,
  }, { on: "a.ts" });
  assert.equal(output(r, "a.ts"), "z.string().email()");
});

test("a chain on a named schema has the name as its base, with the name's methods first", async () => {
  const r = await run(`const s = findSchemas(root).find((s) => s.baseNode); return [s.baseNode.text(), s.type, s.methods.map((m) => m.name)];`, {
    "a.ts": `import { z } from "zod";\nconst User = z.object({}).strict();\nexport const Admin = User.extend({}).optional();\n`,
  });
  assert.deepEqual(output(r), ["User", "object", ["strict", "extend", "optional"]]);
});

test("findSchemas lists every chain once, nested schemas included, in source order", async () => {
  const r = await run(texts, {
    "a.ts": `import { z } from "zod";\nexport const User = z.object({ tags: z.array(z.string().min(1)) }).strict();\n`,
  });
  assert.deepEqual(output(r), [
    "z.object({ tags: z.array(z.string().min(1)) }).strict()",
    "z.array(z.string().min(1))",
    "z.string().min(1)",
  ]);
});

test("isSchema is false for values that only look like chains", async () => {
  const r = await run(`return [isSchema(root.find("list.map($$$)")), isSchema(root.find("Name"))];`, {
    "a.ts": `import { z } from "zod";\nconst Name = z.string();\nconst list = [1];\nexport const out = [list.map((x) => x), Name];\n`,
  });
  assert.deepEqual(output(r), [false, true]);
});

// ---- Object shapes -----------------------------------------------------------

const fields = `return shapeOf(schemaOf(root.find("Target"))).fields.map((f) => [f.key, f.schema?.type ?? null]);`;

test("an object's fields come with their schemas", async () => {
  const r = await run(fields, {
    "a.ts": `import { z } from "zod";\nconst Target = z.object({ id: z.string(), "full-name": z.string().optional(), other: thing });\nexport { Target };\n`,
  });
  assert.deepEqual(output(r), [["id", "string"], ["full-name", "string"], ["other", null]]);
});

test("extend and merge add fields, and pick and omit keep or drop them", async () => {
  const r = await run(fields, {
    "a.ts": `import { z } from "zod";
const Base = z.object({ id: z.string(), secret: z.string() });
const Extra = z.object({ age: z.number() });
const Target = Base.extend({ name: z.string() }).merge(Extra).omit({ secret: true });
export { Target };
`,
  });
  assert.deepEqual(output(r), [["id", "string"], ["name", "string"], ["age", "number"]]);
});

test("a shape spread from another schema's shape adds its fields", async () => {
  const r = await run(fields, {
    "a.ts": `import { z } from "zod";\nconst Base = z.object({ id: z.string() });\nconst Target = z.object({ ...Base.shape, name: z.string() });\nexport { Target };\n`,
  });
  assert.deepEqual(output(r), [["id", "string"], ["name", "string"]]);
});

test("a shape with a spread it can't read is not exact", async () => {
  const r = await run(`return shapeOf(schemaOf(root.find("Target"))).exact;`, {
    "a.ts": `import { z } from "zod";\nexport function make(extra: object) { const Target = z.object({ ...extra, id: z.string() }); return Target; }\n`,
  });
  assert.equal(output(r), false);
});

test("a schema that isn't an object has no shape", async () => {
  const r = await run(`return shapeOf(findSchemas(root)[0]);`, { "a.ts": `import { z } from "zod";\nexport const A = z.string();\n` });
  assert.equal(output(r), null);
});

// ---- Methods and parses --------------------------------------------------------

test("findMethodCalls lists method calls on schemas and on names holding them", async () => {
  const r = await run(`return findMethodCalls(root, ["merge"]).map((c) => [c.receiverNode.text(), c.schema.type]);`, {
    "a.ts": `import { z } from "zod";\nconst A = z.object({});\nconst list = { merge: (x: unknown) => x };\nexport const B = A.merge(z.object({}));\nlist.merge(1);\n`,
  });
  assert.deepEqual(output(r), [["A", "object"]]);
});

test("parses say whether they are safe and async", async () => {
  const r = await run(`return findParses(root).map((p) => [p.method, p.safe, p.async, p.inputNode.text()]);`, {
    "a.ts": `import { z } from "zod";
const User = z.object({});
export async function load(input: unknown) {
  User.parse(input);
  User.safeParse(input);
  await User.parseAsync(input);
  await User.spa(input);
}
`,
  });
  assert.deepEqual(output(r), [
    ["parse", false, false, "input"],
    ["safeParse", true, false, "input"],
    ["parseAsync", false, true, "input"],
    ["spa", true, true, "input"],
  ]);
});

// ---- Refinements -------------------------------------------------------------

test("refinements, transforms and preprocesses list their function, params and async", async () => {
  const r = await run(`return findRefinements(root).map((x) => [x.kind, x.fnNode.text(), x.paramsNode?.text() ?? null, x.async]);`, {
    "a.ts": `import { z } from "zod";
export const A = z.string().refine((s) => s.length > 2, "Too short");
export const B = z.string().superRefine((s, ctx) => {});
export const C = z.string().transform(async (s) => s.trim());
export const D = z.preprocess((v) => String(v), z.string());
`,
  });
  assert.deepEqual(output(r), [
    ["refine", "(s) => s.length > 2", `"Too short"`, false],
    ["superRefine", "(s, ctx) => {}", null, false],
    ["transform", "async (s) => s.trim()", null, true],
    ["preprocess", "(v) => String(v)", null, false],
  ]);
});

// ---- Inferred types and type references --------------------------------------

test("inferred types name their kind and the schema they infer from", async () => {
  const r = await run(`return findInferredTypes(root).map((t) => [t.kind, t.schemaNameNode?.text() ?? null, t.schema?.type ?? null]);`, {
    "a.ts": `import { z } from "zod";
const User = z.object({});
export type A = z.infer<typeof User>;
export type B = z.input<typeof User>;
export type C = z.output<typeof User>;
export type D = z.TypeOf<typeof User>;
`,
  });
  assert.deepEqual(output(r), [["infer", "User", "object"], ["input", "User", "object"], ["output", "User", "object"], ["infer", "User", "object"]]);
});

test("type references name the Zod export and keep their type arguments", async () => {
  const r = await run(`return findTypeReferences(root).map((t) => [t.name, t.typeArgumentNodes.map((a) => a.text())]);`, {
    "a.ts": `import { z, ZodError } from "zod";
type ZodLocal = string;
export const a: z.ZodTypeAny = z.string();
export const b: z.ZodType<string, z.ZodTypeDef, number> = z.string() as never;
export function f(e: ZodError, l: ZodLocal) {}
`,
  });
  assert.deepEqual(output(r), [
    ["ZodTypeAny", []],
    ["ZodType", ["string", "z.ZodTypeDef", "number"]],
    ["ZodTypeDef", []],
    ["ZodError", []],
  ]);
});
