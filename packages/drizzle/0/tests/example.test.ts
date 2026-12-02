import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, symlinkSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { project } from "./harness.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/extra-config-to-array/", import.meta.url));
/** The nearest node_modules/codemod above the package: its own, or the workspace root's. */
let codemod = fileURLToPath(new URL("..", import.meta.url));
while (!existsSync(`${codemod}/node_modules/codemod`) && dirname(codemod) !== codemod) codemod = dirname(codemod);
for (const [name, target] of [["@codemod-models/drizzle-0", fileURLToPath(new URL("..", import.meta.url))], ["codemod", `${codemod}/node_modules/codemod`]] as const) {
  const link = `${EXAMPLE}node_modules/${name}`;
  if (lstatSync(link, { throwIfNoEntry: false })) continue;
  mkdirSync(dirname(link), { recursive: true });
  symlinkSync(target, link, "dir");
}

test("the extra-config-to-array example moves each table's indexes to the array form", async () => {
  const run = await runWorkflow(`${EXAMPLE}workflow.ts`, {
    host: "quickjs",
    target: project({
      "src/schema.ts": `import { pgTable, text, index, unique } from "drizzle-orm/pg-core";
export const users = pgTable("users", { email: text("email"), handle: text("handle") }, (t) => ({
  emailIdx: index("email_idx").on(t.email),
  handleKey: unique().on(t.handle),
}));
`,
    }),
  });
  assert.deepEqual(run.changes, {
    "src/schema.ts": `import { pgTable, text, index, unique } from "drizzle-orm/pg-core";
export const users = pgTable("users", { email: text("email"), handle: text("handle") }, (t) => [index("email_idx").on(t.email), unique().on(t.handle)]);
`,
  });
});
