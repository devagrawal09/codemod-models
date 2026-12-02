import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const customizations = `return findErrorCustomizations(root).map((c) => [c.kind, c.owner, c.message, c.shorthand]);`;

// ---- Custom messages ---------------------------------------------------------

test("a factory's params give required_error, invalid_type_error and message", async () => {
  const r = await run(customizations, {
    "a.ts": `import { z } from "zod";\nexport const A = z.string({ required_error: "Required", invalid_type_error: "Not text", message: "Bad" });\n`,
  });
  assert.deepEqual(output(r), [
    ["required_error", "string", "Required", false],
    ["invalid_type_error", "string", "Not text", false],
    ["message", "string", "Bad", false],
  ]);
});

test("a check's message is a string argument or a message key", async () => {
  const r = await run(customizations, {
    "a.ts": `import { z } from "zod";\nexport const A = z.string().min(2, "Too short").email({ message: "Not an email" });\n`,
  });
  assert.deepEqual(output(r), [["message", "min", "Too short", true], ["message", "email", "Not an email", false]]);
});

test("a message held in a const is read through it", async () => {
  const r = await run(customizations, {
    "a.ts": `import { z } from "zod";\nconst SHORT = "Too short";\nexport const A = z.string().min(2, { message: SHORT });\n`,
  });
  assert.deepEqual(output(r), [["message", "min", "Too short", false]]);
});

test("an object's params and a default's value are told apart", async () => {
  const r = await run(customizations, {
    "a.ts": `import { z } from "zod";\nexport const A = z.object({ message: z.string() }, { errorMap: () => ({ message: "x" }) }).default({ message: "hi" });\n`,
  });
  assert.deepEqual(output(r), [["errorMap", "object", null, false]]);
});

test("refine's params may be a function of the value", async () => {
  const r = await run(customizations, {
    "a.ts": `import { z } from "zod";\nexport const A = z.string().refine((s) => s !== "x", (s) => ({ message: s + " is taken" }));\n`,
  });
  assert.deepEqual(output(r), [["paramsFunction", "refine", null, false]]);
});

test("setErrorMap is a global error map and a parse may pass its own", async () => {
  const r = await run(customizations, {
    "a.ts": `import { z } from "zod";
z.setErrorMap((issue, ctx) => ({ message: ctx.defaultError }));
export const parse = (v: unknown) => z.string().parse(v, { errorMap: () => ({ message: "No" }) });
`,
  });
  assert.deepEqual(output(r), [["globalErrorMap", "setErrorMap", null, false], ["errorMap", "parse", null, false]]);
});

// ---- ZodError ----------------------------------------------------------------

const uses = `return findErrorUses(root).map((u) => [u.member, u.errorNode.text(), u.called]);`;

test("a safe parse's error is a ZodError, through a variable or destructured", async () => {
  const r = await run(uses, {
    "a.ts": `import { z } from "zod";
const User = z.object({});
export function check(input: unknown) {
  const result = User.safeParse(input);
  if (!result.success) result.error.flatten();
  const { error } = User.safeParse(input);
  return error?.errors;
}
`,
  });
  assert.deepEqual(output(r), [["flatten", "result.error", true], ["errors", "error", false]]);
});

test("a value narrowed by instanceof ZodError is a ZodError", async () => {
  const r = await run(uses, {
    "a.ts": `import { z } from "zod";
export function run(fn: () => void) {
  try { fn(); } catch (e) {
    if (e instanceof z.ZodError) return e.format();
    return e instanceof z.ZodError && e.issues;
  }
}
`,
  });
  assert.deepEqual(output(r), [["format", "e", true], ["issues", "e", false]]);
});

test("a parameter typed ZodError is a ZodError", async () => {
  const r = await run(uses, {
    "a.ts": `import { ZodError } from "zod";\nexport const show = (error: ZodError) => error.formErrors;\n`,
  });
  assert.deepEqual(output(r), [["formErrors", "error", false]]);
});

test("members of values not known to be ZodErrors are left out", async () => {
  const r = await run(uses, {
    "a.ts": `import { z } from "zod";\nexport function f(list: string[][], e: Error) { list.flatten(); return e.message; }\n`,
  });
  assert.deepEqual(output(r), []);
});

// ---- Issue codes -------------------------------------------------------------

test("issue codes come from ZodIssueCode and from strings compared with a code", async () => {
  const r = await run(`return findIssueCodes(root).map((c) => [c.code, c.literal]);`, {
    "a.ts": `import { z } from "zod";
export function message(issue: z.ZodIssue) {
  if (issue.code === z.ZodIssueCode.invalid_string) return "format";
  if (issue.code === "invalid_enum_value") return "choice";
  switch (issue.code) { case "too_small": return "small"; case "unrelated": return ""; }
  return issue.path === "too_big" ? "" : "";
}
`,
  });
  assert.deepEqual(output(r), [["invalid_string", false], ["invalid_enum_value", true], ["too_small", true]]);
});
