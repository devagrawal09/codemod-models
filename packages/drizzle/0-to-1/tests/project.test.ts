// Casing, validator imports and the package bump.
import { test } from "node:test";
import assert from "node:assert/strict";
import { drizzle0Package, leftOver, migrate, migrates } from "./harness.ts";

test("a client's casing moves onto every table, schema and creator", async () => {
  await migrates({
    "src/schema.ts": `import { pgTable, pgSchema, pgTableCreator, integer } from "drizzle-orm/pg-core";
const auth = pgSchema("auth");
const table = pgTableCreator((name) => \`app_\${name}\`);
export const users = pgTable("users", { userId: integer() });
export const sessions = auth.table("sessions", { sessionId: integer() });
export const logs = table("logs", { logId: integer() });
`,
    "src/db.ts": `import { drizzle } from "drizzle-orm/postgres-js";\nexport const db = drizzle({ connection: "", casing: "snake_case" });\n`,
  }, {
    "src/schema.ts": `import { pgTable, pgSchema, pgTableCreator, integer, snakeCase } from "drizzle-orm/pg-core";
const auth = snakeCase.schema("auth");
const table = pgTableCreator((name) => \`app_\${name}\`, "snake_case");
export const users = snakeCase.table("users", { userId: integer() });
export const sessions = auth.table("sessions", { sessionId: integer() });
export const logs = table("logs", { logId: integer() });
`,
    "src/db.ts": `import { drizzle } from "drizzle-orm/postgres-js";\nexport const db = drizzle({ connection: "" });\n`,
  });
});

test("a table with row-level security under a client casing is left for you", async () => {
  const left = await leftOver({
    "src/schema.ts": `import { pgTable, integer } from "drizzle-orm/pg-core";\nexport const users = pgTable.withRLS("users", { userId: integer() });\n`,
    "src/db.ts": `import { drizzle } from "drizzle-orm/postgres-js";\nexport const db = drizzle({ connection: "", casing: "snake_case" });\n`,
  });
  assert.equal(left.length, 1);
  assert.match(left[0]!, /src\/schema\.ts:2:\d+: users uses pgTable\.withRLS, which has no snakeCase form/);
});

test("clients with different casings stop the migration before it writes anything", async () => {
  await assert.rejects(
    migrate({
      "src/a.ts": `import { drizzle } from "drizzle-orm/postgres-js";\nexport const a = drizzle({ connection: "", casing: "snake_case" });\n`,
      "src/b.ts": `import { drizzle } from "drizzle-orm/postgres-js";\nexport const b = drizzle({ connection: "", casing: "camelCase" });\n`,
    }),
    /clients set different casings \(snake_case, camelCase\)/,
  );
});

test("validator imports and re-exports move into drizzle-orm", async () => {
  await migrates({
    "src/validate.ts": `import { createInsertSchema } from "drizzle-zod";\nexport { createSelectSchema } from 'drizzle-valibot';\n`,
  }, {
    "src/validate.ts": `import { createInsertSchema } from "drizzle-orm/zod";\nexport { createSelectSchema } from 'drizzle-orm/valibot';\n`,
  });
});

test("drizzle-orm and drizzle-kit move to 1.x, and the validator packages go", async () => {
  const run = await migrate({ "package.json": drizzle0Package({ "drizzle-zod": "^0.8.3" }) });
  const pkg = JSON.parse(run.files["package.json"]!);
  assert.deepEqual(
    { orm: pkg.dependencies["drizzle-orm"], kit: pkg.devDependencies["drizzle-kit"], zod: pkg.dependencies["drizzle-zod"] },
    { orm: "^1.0.0-rc.3", kit: "^1.0.0-rc.3", zod: undefined },
  );
});

test("a project already on 1.x is left alone", async () => {
  const pkg = JSON.stringify({ name: "app", dependencies: { "drizzle-orm": "1.0.0-rc.3" } });
  const schema = `import { pgTable, integer } from "drizzle-orm/pg-core";\nexport const users = pgTable("users", { id: integer() });\n`;
  const run = await migrate({ "package.json": pkg, "src/schema.ts": schema, "src/q.ts": `import { db } from "./db";\nexport const q = db.query.users.findMany({ orderBy: [users.id] });\n` });
  assert.deepEqual(run.changes, {});
});
