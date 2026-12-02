import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const customizations = `return findErrorCustomizations(root).map((c) => [c.kind, c.owner, c.message, c.shorthand]);`;

// ---- Custom errors -----------------------------------------------------------

test("a factory's error may be a string, a function of the issue, or the deprecated message", async () => {
  const r = await run(customizations, {
    "a.ts": `import { z } from "zod";
export const A = z.string({ error: "Not text" });
export const B = z.number({ error: (issue) => issue.input === undefined ? "Required" : "Not a number" });
export const C = z.boolean({ message: "Not a flag" });
export const D = z.email("Not an email");
`,
  });
  assert.deepEqual(output(r), [
    ["error", "string", "Not text", false],
    ["error", "number", null, false],
    ["message", "boolean", "Not a flag", false],
    ["error", "email", "Not an email", true],
  ]);
});

test("a check's error is a string argument or an error key", async () => {
  const r = await run(customizations, {
    "a.ts": `import { z } from "zod";\nexport const A = z.string().min(2, "Too short").max(9, { error: "Too long" });\n`,
  });
  assert.deepEqual(output(r), [["error", "min", "Too short", true], ["error", "max", "Too long", false]]);
});

test("Mini's check functions carry their own errors", async () => {
  const r = await run(customizations, {
    "a.ts": `import * as z from "zod/mini";\nexport const A = z.string().check(z.minLength(2, "Too short"), z.regex(/x/, { error: "No x" }));\n`,
  });
  assert.deepEqual(output(r), [["error", "minLength", "Too short", true], ["error", "regex", "No x", false]]);
});

test("z.config sets a global error map, a locale, or a locale error map", async () => {
  const r = await run(customizations, {
    "a.ts": `import { z } from "zod";
z.config({ customError: (issue) => "Bad" });
z.config(z.locales.fr());
export const parse = (v: unknown) => z.string().parse(v, { error: () => "No" });
`,
  });
  assert.deepEqual(output(r), [["globalError", "config", null, false], ["locale", "config", null, false], ["error", "parse", null, false]]);
});

// ---- ZodError ----------------------------------------------------------------

const uses = `return findErrorUses(root).map((u) => [u.member, u.errorNode.text(), u.via]);`;

test("a safe parse's error is a ZodError, read through members or Zod's error functions", async () => {
  const r = await run(uses, {
    "a.ts": `import { z } from "zod";
const User = z.object({});
export function check(input: unknown) {
  const result = User.safeParse(input);
  if (!result.success) return z.treeifyError(result.error);
  const { error } = User.safeParse(input);
  return error?.issues;
}
`,
  });
  assert.deepEqual(output(r), [["treeifyError", "result.error", "function"], ["issues", "error", "member"]]);
});

test("a value narrowed by instanceof ZodError is a ZodError", async () => {
  const r = await run(uses, {
    "a.ts": `import { z } from "zod";
export function run(fn: () => void) {
  try { fn(); } catch (e) { if (e instanceof z.ZodError) return e.flatten(); }
}
`,
  });
  assert.deepEqual(output(r), [["flatten", "e", "member"]]);
});

// ---- Issue codes -------------------------------------------------------------

test("issue codes come from strings compared with a code, and from the deprecated ZodIssueCode", async () => {
  const r = await run(`return findIssueCodes(root).map((c) => [c.code, c.literal]);`, {
    "a.ts": `import { z } from "zod";
export function message(issue: z.core.$ZodIssue) {
  if (issue.code === "invalid_format") return "format";
  if (issue.code === z.ZodIssueCode.invalid_value) return "choice";
  switch (issue.code) { case "too_small": return "small"; case "invalid_string": return ""; }
  return "";
}
`,
  });
  assert.deepEqual(output(r), [["invalid_format", true], ["invalid_value", false], ["too_small", true]]);
});
