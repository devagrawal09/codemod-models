import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, output, run } from "./harness.ts";

const ZOD_3_25 = JSON.stringify({ dependencies: { zod: "^3.25.0" } });
const rewrite = (helper: string) => `return root.commitEdits(${helper}(root));`;

// ---- useRootImport -----------------------------------------------------------

test("zod/v4 subpath imports move to zod and zod/mini", async () => {
  const r = await run(rewrite("useRootImport"), {
    "a.ts": `import { z } from "zod/v4";
import * as m from 'zod/v4/mini';
export type { ZodError } from "zod/v4";
const lazy = () => import("zod/v4-mini");
import { core } from "zod/v4/core";
`,
  });
  assert.equal(output(r), `import { z } from "zod";
import * as m from 'zod/mini';
export type { ZodError } from "zod";
const lazy = () => import("zod/mini");
import { core } from "zod/v4/core";
`);
});

test("useRootImport throws on zod 3.25, where zod is still Zod 3", async () => {
  const r = await run(rewrite("useRootImport"), { "package.json": ZOD_3_25, "a.ts": `import { z } from "zod/v4";\n` });
  assert.match(failure(r), /a\.ts:1: this package's zod serves Zod 4 only under zod\/v4/);
});

// ---- Deprecated APIs ---------------------------------------------------------

const cases: [string, string, string][] = [
  ["message params become error", `z.string({ message: "Bad" }).min(2, { message: "Short" })`, `z.string({ error: "Bad" }).min(2, { error: "Short" })`],
  [".strict() and .passthrough() after z.object() become strictObject and looseObject", `[z.object({ a: z.string() }).strict(), z.object({}).passthrough()]`, `[z.strictObject({ a: z.string() }), z.looseObject({})]`],
  [".strip() after z.object() goes", `z.object({ a: z.string() }).strip()`, `z.object({ a: z.string() })`],
  [".merge(X) becomes .extend(X.shape)", `z.object({ a: z.string() }).merge(Other)`, `z.object({ a: z.string() }).extend(Other.shape)`],
  ["a string format method becomes its top-level factory, keeping its params", `z.string().email({ message: "Bad" }).max(80)`, `z.email({ error: "Bad" }).max(80)`],
  ["date and time formats move to z.iso", `z.string().datetime({ offset: true })`, `z.iso.datetime({ offset: true })`],
  ["z.nativeEnum becomes z.enum", `z.nativeEnum(Role)`, `z.enum(Role)`],
  [".isOptional() asks safeParse(undefined)", `Name.isOptional()`, `Name.safeParse(undefined).success`],
];

for (const [name, before, after] of cases) {
  test(name, async () => {
    const preamble = `import { z } from "zod";\nenum Role { A = "a" }\nconst Other = z.object({ b: z.number() });\nconst Name = z.string();\n`;
    const r = await run(rewrite("replaceDeprecated"), { "a.ts": `${preamble}export const X = ${before};\n` });
    assert.equal(output(r), `${preamble}export const X = ${after};\n`);
  });
}

test("rewrites inside a moved schema land in its new place", async () => {
  const r = await run(rewrite("replaceDeprecated"), {
    "a.ts": `import { z } from "zod";\nexport const X = z.object({ inner: z.object({ id: z.string().uuid() }).strict() }).passthrough();\n`,
  });
  assert.equal(output(r), `import { z } from "zod";\nexport const X = z.looseObject({ inner: z.strictObject({ id: z.uuid() }) });\n`);
});

test("a ZodError's format() and flatten() become Zod's error functions", async () => {
  const r = await run(rewrite("replaceDeprecated"), {
    "a.ts": `import { z } from "zod";
const User = z.object({});
export function check(input: unknown) {
  const result = User.safeParse(input);
  if (!result.success) return [result.error.format(), result.error.flatten()];
}
`,
  });
  assert.equal(output(r), `import { z } from "zod";
const User = z.object({});
export function check(input: unknown) {
  const result = User.safeParse(input);
  if (!result.success) return [z.formatError(result.error), z.flattenError(result.error)];
}
`);
});

test("z.ZodIssueCode members become their strings", async () => {
  const r = await run(rewrite("replaceDeprecated"), {
    "a.ts": `import { z } from "zod";\nexport const isFormat = (code: string) => code === z.ZodIssueCode.invalid_format;\n`,
  });
  assert.equal(output(r), `import { z } from "zod";\nexport const isFormat = (code: string) => code === "invalid_format";\n`);
});

test("findDeprecated lists what replaceDeprecated leaves, and why", async () => {
  const r = await run(`return findDeprecated(root).filter((d) => !d.fixable).map((d) => [d.api, d.replacement, d.reason]);`, {
    "a.ts": `import { z } from "zod";
const Base = z.object({});
export const A = Base.strict();
export const B = z.string().trim().email();
export const C = z.string().superRefine((s, ctx) => {});
export const D = z.string({ message: "a", error: "b" });
`,
  });
  assert.deepEqual(output(r), [
    [".strict()", "z.strictObject()", "it isn't called directly on a z.object() call"],
    [".email()", "z.email()", "it doesn't follow z.string() directly"],
    [".superRefine()", ".check()", "its ctx.addIssue calls need rewriting by hand"],
    ["message", "error", "the params also set error"],
  ]);
});

test("code that uses no deprecated API is left as it is", async () => {
  const source = `import { z } from "zod";\nexport const A = z.strictObject({ id: z.uuid(), at: z.iso.datetime() }).extend({ b: z.email({ error: "x" }) });\n`;
  const r = await run(rewrite("replaceDeprecated"), { "a.ts": source });
  assert.equal(output(r), source);
});
