import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { runWorkflow } from "codemod/testing";

import { ZOD_3 } from "./harness.ts";

const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));

const target = {
  "package.json": ZOD_3,
  "src/user.ts": `import { z } from "zod";
export const User = z.object({
  id: z.string().uuid(),
  name: z.string({ required_error: "Name is required" }).min(2, { message: "Too short" }),
  tags: z.record(z.string()),
}).strict();
export const check = (input: unknown) => {
  const result = User.safeParse(input);
  return result.success ? null : result.error.flatten();
};
`,
  "src/legacy.ts": `import { z } from "zod";
export const Partial = z.object({ a: z.object({ b: z.string() }) }).deepPartial();
`,
  "other/package.json": JSON.stringify({ dependencies: { zod: "^4.1.0" } }),
  "other/a.ts": `import { z } from "zod";\nexport const A = z.string({ message: "untouched" });\n`,
};

test("the workflow migrates Zod 3 packages to Zod 4 and bumps zod", async () => {
  const r = await runWorkflow(workflow, { host: "quickjs", target });
  assert.deepEqual(r.changes, {
    "package.json": JSON.stringify({ dependencies: { zod: "^4.0.0" } }),
    "src/user.ts": `import { z } from "zod";
export const User = z.strictObject({
  id: z.guid(),
  name: z.string({ error: (issue) => issue.input === undefined ? "Name is required" : undefined }).min(2, { error: "Too short" }),
  tags: z.record(z.string(), z.string()),
});
export const check = (input: unknown) => {
  const result = User.safeParse(input);
  return result.success ? null : z.flattenError(result.error);
};
`,
  });
});

test("the workflow returns what it leaves for a person", async () => {
  const r = await runWorkflow(workflow, { host: "quickjs", target });
  assert.deepEqual((r.output as { leftForYou: string[] }).leftForYou, [
    "src/legacy.ts:2: .deepPartial(): Zod 4 has no .deepPartial(); make each nested object .partial() where you need it",
  ]);
});
