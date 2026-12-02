// Schemas made from tables with drizzle-orm/zod and its kin.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

test("createInsertSchema(users, refine) gives the library, table and refinements", async () => {
  const out = await inStep(() => drizzle().findValidators(parseFile("src/v.ts")).map((v) => [v.api, v.library, v.module, v.tableNode?.text(), v.refineNode?.text()]), project({
    "src/v.ts": `import { createInsertSchema } from "drizzle-orm/zod";\nimport { users } from "./schema";\nexport const s = createInsertSchema(users, { email: (s) => s.email() });`,
  }));
  assert.deepEqual(out, [["createInsertSchema", "zod", "drizzle-orm/zod", "users", "{ email: (s) => s.email() }"]]);
});

for (const [module, library] of [["drizzle-orm/valibot", "valibot"], ["drizzle-orm/typebox", "typebox"], ["drizzle-orm/arktype", "arktype"], ["drizzle-orm/effect-schema", "effect"]]) {
  test(`${module} schemas are ${library} validators`, async () => {
    const out = await inStep(() => drizzle().findValidators(parseFile("src/v.ts")).map((v) => v.library), project({
      "src/v.ts": `import { createSelectSchema } from "${module}";\nexport const s = createSelectSchema(users);`,
    }));
    assert.deepEqual(out, [library]);
  });
}

test("the old drizzle-zod package isn't a 1.x validator", async () => {
  const out = await inStep(() => drizzle().findValidators(parseFile("src/v.ts")).length, project({
    "src/v.ts": `import { createSelectSchema } from "drizzle-zod";\nexport const s = createSelectSchema(users);`,
  }));
  assert.equal(out, 0);
});
