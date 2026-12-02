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
  ["a named factory", `import { email as mail } from "zod";\nexport const A = mail();`],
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

// ---- Schema records ----------------------------------------------------------

test("a chain records its factory and its methods in call order", async () => {
  const r = await run(`const [s] = findSchemas(root); return [s.type, s.methods.map((m) => m.name), s.argumentNodes.length, s.mini];`, {
    "a.ts": `import { z } from "zod";\nexport const Age = z.number({ error: "x" }).int().min(0).optional();\n`,
  });
  assert.deepEqual(output(r), ["number", ["int", "min", "optional"], 1, false]);
});

test("top-level formats and iso factories are named as Zod exports them", async () => {
  const r = await run(`return findSchemas(root).map((s) => s.type);`, {
    "a.ts": `import { z } from "zod";\nexport const A = z.email();\nexport const B = z.iso.datetime();\nexport const C = z.coerce.number();\n`,
  });
  assert.deepEqual(output(r), ["email", "iso.datetime", "coerce.number"]);
});

test("Mini schemas are marked, and wrappers expose the schema they wrap", async () => {
  const r = await run(`return findSchemas(root).map((s) => [s.node.text(), s.mini, s.optional, s.innerNode?.text() ?? null]);`, {
    "a.ts": `import * as z from "zod/mini";\nexport const A = z.optional(z.string());\n`,
  });
  assert.deepEqual(output(r), [
    ["z.optional(z.string())", true, true, "z.string()"],
    ["z.string()", true, false, null],
  ]);
});

test("a name holding a schema resolves to it, across files", async () => {
  const r = await run(`const name = root.find("Email"); return schemaOf(name).node.text();`, {
    "schemas.ts": `import { z } from "zod";\nexport const Email = z.email();\n`,
    "a.ts": `import { Email } from "./schemas";\nexport const check = (v: unknown) => Email;\n`,
  }, { on: "a.ts" });
  assert.equal(output(r, "a.ts"), "z.email()");
});

test("findSchemas lists every chain once, nested schemas included, in source order", async () => {
  const r = await run(texts, {
    "a.ts": `import { z } from "zod";\nexport const User = z.strictObject({ tags: z.array(z.string().min(1)) });\n`,
  });
  assert.deepEqual(output(r), [
    "z.strictObject({ tags: z.array(z.string().min(1)) })",
    "z.array(z.string().min(1))",
    "z.string().min(1)",
  ]);
});

// ---- Object shapes -----------------------------------------------------------

const fields = `return shapeOf(schemaOf(root.find("Target"))).fields.map((f) => [f.key, f.schema?.type ?? null]);`;

test("extend, safeExtend, pick and omit add, keep or drop fields", async () => {
  const r = await run(fields, {
    "a.ts": `import { z } from "zod";
const Base = z.object({ id: z.string(), secret: z.string() });
const Target = Base.extend({ name: z.string() }).safeExtend({ age: z.number() }).omit({ secret: true });
export { Target };
`,
  });
  assert.deepEqual(output(r), [["id", "string"], ["name", "string"], ["age", "number"]]);
});

test("Mini's object functions derive shapes the same way", async () => {
  const r = await run(fields, {
    "a.ts": `import * as z from "zod/mini";
const Base = z.object({ id: z.string(), secret: z.string() });
const Target = z.pick(z.extend(Base, { name: z.string() }), { id: true, name: true });
export { Target };
`,
  });
  assert.deepEqual(output(r), [["id", "string"], ["name", "string"]]);
});

test("a shape spread from another schema's shape adds its fields", async () => {
  const r = await run(fields, {
    "a.ts": `import { z } from "zod";\nconst Base = z.object({ id: z.string() });\nconst Target = z.object({ ...Base.shape, name: z.string() });\nexport { Target };\n`,
  });
  assert.deepEqual(output(r), [["id", "string"], ["name", "string"]]);
});

// ---- Methods and parses --------------------------------------------------------

test("parses say whether they are safe, async, and which way a codec runs", async () => {
  const r = await run(`return findParses(root).map((p) => [p.method, p.safe, p.async, p.direction]);`, {
    "a.ts": `import { z } from "zod";
const Dates = z.codec(z.iso.datetime(), z.date(), { decode: (s) => new Date(s), encode: (d) => d.toISOString() });
export async function load(input: string) {
  Dates.parse(input);
  await Dates.safeParseAsync(input);
  Dates.decode(input);
  Dates.safeEncode(new Date());
}
`,
  });
  assert.deepEqual(output(r), [
    ["parse", false, false, "parse"],
    ["safeParseAsync", true, true, "parse"],
    ["decode", false, false, "decode"],
    ["safeEncode", true, false, "encode"],
  ]);
});

// ---- Refinements -------------------------------------------------------------

test("refinements, checks, overwrites and transforms list their function and params", async () => {
  const r = await run(`return findRefinements(root).map((x) => [x.kind, x.fnNode.text(), x.paramsNode?.text() ?? null]);`, {
    "a.ts": `import { z } from "zod";
export const A = z.string().refine((s) => s.length > 2, "Too short");
export const B = z.string().check((ctx) => {});
export const C = z.string().overwrite((s) => s.trim());
export const D = z.string().transform((s) => s.length);
`,
  });
  assert.deepEqual(output(r), [
    ["refine", "(s) => s.length > 2", `"Too short"`],
    ["check", "(ctx) => {}", null],
    ["overwrite", "(s) => s.trim()", null],
    ["transform", "(s) => s.length", null],
  ]);
});

test("Mini's checks passed to .check() are refinements of their schema", async () => {
  const r = await run(`return findRefinements(root).map((x) => [x.kind, x.schemaNode.text(), x.fnNode.text()]);`, {
    "a.ts": `import * as z from "zod/mini";\nexport const A = z.string().check(z.refine((s) => s !== "x"), z.overwrite((s) => s.trim()));\n`,
  });
  assert.deepEqual(output(r), [
    ["refine", "z.string()", `(s) => s !== "x"`],
    ["overwrite", "z.string()", "(s) => s.trim()"],
  ]);
});

// ---- Inferred types ----------------------------------------------------------

test("inferred types name their kind and the schema they infer from", async () => {
  const r = await run(`return findInferredTypes(root).map((t) => [t.kind, t.schemaNameNode?.text() ?? null, t.schema?.type ?? null]);`, {
    "a.ts": `import { z } from "zod";
const User = z.object({});
export type A = z.infer<typeof User>;
export type B = z.input<typeof User>;
export type C = z.output<typeof User>;
`,
  });
  assert.deepEqual(output(r), [["infer", "User", "object"], ["input", "User", "object"], ["output", "User", "object"]]);
});
