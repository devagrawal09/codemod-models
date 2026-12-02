import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, symlinkSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { project } from "./harness.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/check-relations/", import.meta.url));
/** The nearest node_modules/codemod above the package: its own, or the workspace root's. */
let codemod = fileURLToPath(new URL("..", import.meta.url));
while (!existsSync(`${codemod}/node_modules/codemod`) && dirname(codemod) !== codemod) codemod = dirname(codemod);
for (const [name, target] of [["@codemod-models/drizzle-1", fileURLToPath(new URL("..", import.meta.url))], ["codemod", `${codemod}/node_modules/codemod`]] as const) {
  const link = `${EXAMPLE}node_modules/${name}`;
  if (lstatSync(link, { throwIfNoEntry: false })) continue;
  mkdirSync(dirname(link), { recursive: true });
  symlinkSync(target, link, "dir");
}

test("the check-relations example lists a relation with no columns and nothing back", async () => {
  const run = await runWorkflow(`${EXAMPLE}workflow.ts`, {
    host: "quickjs",
    target: project({
      "src/schema.ts": `import { pgTable, integer } from "drizzle-orm/pg-core";
export const users = pgTable("users", { id: integer() });
export const posts = pgTable("posts", { authorId: integer() });
`,
      "src/relations.ts": `import { defineRelations } from "drizzle-orm";
import * as schema from "./schema";
export const relations = defineRelations(schema, (r) => ({
  users: { posts: r.many.posts() },
}));
`,
    }),
  });
  assert.deepEqual(run.output, { problems: ["src/relations.ts:4: users.posts has no from and to, and posts has no relation back"] });
});
