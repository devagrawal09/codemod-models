import { test } from "node:test";
import assert from "node:assert/strict";

import { output, rewrite, run } from "./harness.ts";

const cases: [string, string, string, string][] = [
  // Error params
  ["required_error alone becomes an error function for a missing value", "migrateErrorParams(root)",
    `z.string({ required_error: "Required" })`,
    `z.string({ error: (issue) => issue.input === undefined ? "Required" : undefined })`],
  ["required_error and invalid_type_error become one error function", "migrateErrorParams(root)",
    `z.number({ required_error: "Required", invalid_type_error: "Not a number" })`,
    `z.number({ error: (issue) => issue.input === undefined ? "Required" : "Not a number" })`],
  ["a message beside them wins, as it did", "migrateErrorParams(root)",
    `z.string({ required_error: "Required", message: "Bad" })`,
    `z.string({ message: "Bad" })`],
  ["an errorMap returning { message } becomes an error function, with ctx.defaultError as undefined", "migrateErrorParams(root)",
    `z.string({ errorMap: (issue, ctx) => ({ message: issue.code === "too_small" ? "Short" : ctx.defaultError }) })`,
    `z.string({ error: (issue) => issue.code === "too_small" ? "Short" : undefined })`],
  ["z.setErrorMap becomes z.config({ customError })", "migrateErrorParams(root)",
    `z.setErrorMap((issue, ctx) => ({ message: ctx.data === "" ? "Empty" : ctx.defaultError }))`,
    `z.config({ customError: (issue) => issue.input === "" ? "Empty" : undefined })`],
  ["refine's params function becomes an error function reading issue.input", "migrateErrorParams(root)",
    `z.string().refine((s) => s !== "admin", (val) => ({ message: \`\${val} is taken\` }))`,
    `z.string().refine((s) => s !== "admin", { error: (issue) => \`\${issue.input} is taken\` })`],
  // ZodError
  ["a ZodError's errors become issues and formErrors becomes z.flattenError", "migrateErrorMembers(root)",
    `export const show = (e: z.ZodError) => [e.errors, e.formErrors]`,
    `export const show = (e: z.ZodError) => [e.issues, z.flattenError(e)]`],
  // Issue codes
  ["renamed issue codes move in strings and ZodIssueCode members", "migrateIssueCodes(root)",
    `export const f = (i: z.ZodIssue) => i.code === "invalid_string" || i.code === z.ZodIssueCode.invalid_enum_value`,
    `export const f = (i: z.ZodIssue) => i.code === "invalid_format" || i.code === z.ZodIssueCode.invalid_value`],
  // Schemas
  ["a default after a transform becomes a prefault", "migrateSchemas(root)",
    `z.string().transform((s) => s.length).default("")`,
    `z.string().transform((s) => s.length).prefault("")`],
  ["a default on a plain schema stays", "migrateSchemas(root)",
    `z.string().default("")`,
    `z.string().default("")`],
  ["a single-argument record gets string keys", "migrateSchemas(root)",
    `z.record(z.number())`,
    `z.record(z.string(), z.number())`],
  ["a record keyed by an enum becomes a partial record", "migrateSchemas(root)",
    `z.record(z.enum(["a", "b"]), z.number())`,
    `z.partialRecord(z.enum(["a", "b"]), z.number())`],
  [".uuid() becomes .guid(), which keeps Zod 3's check", "migrateSchemas(root)",
    `z.string().uuid()`,
    `z.string().guid()`],
  [".uuid() stays with uuid: \"uuid\"", `migrateSchemas(root, { uuid: "uuid" })`,
    `z.string().uuid()`,
    `z.string().uuid()`],
  [".ip() becomes a union of both versions", "migrateSchemas(root)",
    `z.string().ip().optional()`,
    `z.union([z.ipv4(), z.ipv6()]).optional()`],
  [".cidr({ version: \"v4\" }) becomes z.cidrv4()", "migrateSchemas(root)",
    `z.string().cidr({ version: "v4", message: "Bad" })`,
    `z.cidrv4({ error: "Bad" })`],
  [".nonstrict() becomes .passthrough() and .Enum becomes .enum", "migrateSchemas(root)",
    `[z.object({}).nonstrict(), Role.Enum.admin]`,
    `[z.object({}).passthrough(), Role.enum.admin]`],
  ["o-shorthands become optional schemas", "migrateSchemas(root)",
    `z.ostring()`,
    `z.string().optional()`],
  [".safe() keeps allowing non-integers", "migrateSchemas(root)",
    `z.number().safe()`,
    `z.number().min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER)`],
  ["z.function().args().returns() becomes input and output", "migrateSchemas(root)",
    `z.function().args(z.string(), z.number()).returns(z.boolean()).implement((a, b) => true)`,
    `z.function({ input: [z.string(), z.number()], output: z.boolean() }).implement((a, b) => true)`],
  ["a fatal issue in superRefine stops with continue: false", "migrateSchemas(root)",
    `z.string().superRefine((s, ctx) => { ctx.addIssue({ code: "custom", fatal: true }); })`,
    `z.string().superRefine((s, ctx) => { ctx.addIssue({ code: "custom", continue: false }); })`],
  // Types
  ["ZodTypeAny becomes ZodType and ZodType drops its Def argument", "migrateTypes(root)",
    `export type A = z.ZodTypeAny;\nexport type B = z.ZodType<string, z.ZodTypeDef, number>`,
    `export type A = z.ZodType;\nexport type B = z.ZodType<string, number>`],
  ["z.TypeOf becomes z.infer", "migrateTypes(root)",
    `const User = z.object({});\nexport type U = z.TypeOf<typeof User>`,
    `const User = z.object({});\nexport type U = z.infer<typeof User>`],
  // Imports
  ["zod/v3 imports move to zod", "migrateImports(root)",
    `import { z as v3 } from "zod/v3"`,
    `import { z as v3 } from "zod"`],
];

// A case is an expression (exported as X) or whole statements.
const statement = (s: string) => (/^(export|import|const) /.test(s) ? `${s};\n` : `export const X = ${s};\n`);

for (const [name, helper, before, after] of cases) {
  test(name, async () => {
    const preamble = `import { z } from "zod";\nconst Role = z.enum(["admin"]);\n`;
    assert.equal(await rewrite(helper, statement(before), preamble), statement(after));
  });
}

test("a named import of a renamed type is renamed, or dropped when the new name is imported", async () => {
  assert.equal(
    await rewrite("migrateTypes(root)", `import { ZodTypeAny, ZodType, z } from "zod";\nexport type A = ZodTypeAny | ZodType;\n`, ""),
    `import { ZodType, z } from "zod";\nexport type A = ZodType | ZodType;\n`,
  );
});

test("migrateImports with to: \"zod/v4\" moves zod imports for a file-by-file move on zod 3.25", async () => {
  assert.equal(await rewrite(`migrateImports(root, { to: "zod/v4" })`, `import { z } from 'zod';\n`, ""), `import { z } from 'zod/v4';\n`);
});

test("migrateFile's edits compose: an error map inside a moved schema lands in its new place", async () => {
  assert.equal(
    await rewrite("migrateFile(root)", `export const X = z.ostring({ errorMap: () => ({ message: "Bad" }) });\n`),
    `export const X = z.string({ error: () => "Bad" }).optional();\n`,
  );
});

test("findManualSteps lists what the helpers leave, and why", async () => {
  const r = await run(`return findManualSteps(root).map((m) => m.api);`, {
    "a.ts": `import { z } from "zod";
const User = z.object({ a: z.object({ b: z.string() }) });
export const A = User.deepPartial();
export const B = z.string({ errorMap: myMap });
export const C = z.string().trim().ip();
export const D = z.string().superRefine((s, ctx) => { if (ctx.path.length) {} });
export type E = z.ZodEffects<typeof User>;
export const f = (i: z.ZodIssue) => i.code === "not_finite";
export const g = User._def;
declare const myMap: z.ZodErrorMap;
`,
  });
  assert.deepEqual(output(r), [".deepPartial()", "errorMap", ".ip()", "ctx.path", "ZodEffects", "not_finite", "._def", "ZodErrorMap"]);
});
