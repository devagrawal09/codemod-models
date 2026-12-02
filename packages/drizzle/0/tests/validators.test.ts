// Schemas made from tables with drizzle-zod and friends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

test("createInsertSchema(users, refine) gives the library, table and refinements", async () => {
  const out = await inStep(() => drizzle().findValidators(parseFile("src/v.ts")).map((v) => [v.api, v.library, v.module, v.tableNode?.text(), v.refineNode?.text()]), project({
    "src/v.ts": `import { createInsertSchema } from "drizzle-zod";\nimport { users } from "./schema";\nexport const s = createInsertSchema(users, { email: (s) => s.email() });`,
  }));
  assert.deepEqual(out, [["createInsertSchema", "zod", "drizzle-zod", "users", "{ email: (s) => s.email() }"]]);
});

for (const [module, library] of [["drizzle-valibot", "valibot"], ["drizzle-typebox", "typebox"], ["drizzle-arktype", "arktype"]]) {
  test(`${module} schemas are ${library} validators`, async () => {
    const out = await inStep(() => drizzle().findValidators(parseFile("src/v.ts")).map((v) => v.library), project({
      "src/v.ts": `import { createSelectSchema } from "${module}";\nexport const s = createSelectSchema(users);`,
    }));
    assert.deepEqual(out, [library]);
  });
}

test("createSchemaFactory has no table", async () => {
  const out = await inStep(() => drizzle().findValidators(parseFile("src/v.ts")).map((v) => [v.api, v.tableNode]), project({
    "src/v.ts": `import { createSchemaFactory } from "drizzle-zod";\nexport const { createInsertSchema } = createSchemaFactory({ coerce: true });`,
  }));
  assert.deepEqual(out, [["createSchemaFactory", null]]);
});
