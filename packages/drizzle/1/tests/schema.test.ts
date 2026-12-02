// Tables, columns and enums.
import { test } from "node:test";
import assert from "node:assert/strict";
import { errorOf, inStep, project } from "./harness.ts";

const tableOfFile = (body: string) => project({ "src/schema.ts": body });

test("a pgTable call is a table with its const name, database name and dialect", async () => {
  const out = await inStep(() => drizzle().findTables(parseFile("src/schema.ts")).map((t) => [t.name, t.dbName, t.dialect, t.api, t.exported]), tableOfFile(
    `import { pgTable, serial } from "drizzle-orm/pg-core";\nexport const users = pgTable("users", { id: serial("id") });`,
  ));
  assert.deepEqual(out, [["users", "users", "pg", "pgTable", true]]);
});

for (const [fn, module, dialect] of [["mysqlTable", "mysql-core", "mysql"], ["sqliteTable", "sqlite-core", "sqlite"], ["singlestoreTable", "singlestore-core", "singlestore"], ["cockroachTable", "cockroach-core", "cockroach"], ["mssqlTable", "mssql-core", "mssql"]]) {
  test(`a ${fn} table is a ${dialect} table`, async () => {
    const out = await inStep(() => drizzle().findTables(parseFile("src/schema.ts")).map((t) => t.dialect), tableOfFile(
      `import { ${fn}, int } from "drizzle-orm/${module}";\nexport const users = ${fn}("users", { id: int("id") });`,
    ));
    assert.deepEqual(out, [dialect]);
  });
}

test("a pgSchema's .table() is a table in that schema", async () => {
  const out = await inStep(() => drizzle().findTables(parseFile("src/schema.ts")).map((t) => [t.name, t.schema, t.api]), tableOfFile(
    `import { pgSchema, text } from "drizzle-orm/pg-core";\nconst auth = pgSchema("auth");\nexport const users = auth.table("users", { id: text("id") });`,
  ));
  assert.deepEqual(out, [["users", "auth", "schema.table"]]);
});

test("a pgTableCreator's function builds tables", async () => {
  const out = await inStep(() => drizzle().findTables(parseFile("src/schema.ts")).map((t) => [t.name, t.api]), tableOfFile(
    `import { pgTableCreator, text } from "drizzle-orm/pg-core";\nconst createTable = pgTableCreator((name) => \`app_\${name}\`);\nexport const users = createTable("users", { id: text("id") });`,
  ));
  assert.deepEqual(out, [["users", "creator"]]);
});

test("snakeCase.table is a table whose columns get snake_case names", async () => {
  const out = await inStep(() => drizzle().findTables(parseFile("src/schema.ts")).map((t) => [t.name, t.api, t.casing, t.dialect]), tableOfFile(
    `import { snakeCase, camelCase, text } from "drizzle-orm/pg-core";\nexport const users = snakeCase.table("users", { firstName: text() });\nexport const posts = camelCase.table("posts", { id: text() });`,
  ));
  assert.deepEqual(out, [["users", "casing.table", "snake_case", "pg"], ["posts", "casing.table", "camelCase", "pg"]]);
});

test("snakeCase.schema(\"auth\").table is a table in that schema with that casing", async () => {
  const out = await inStep(() => drizzle().findTables(parseFile("src/schema.ts")).map((t) => [t.schema, t.casing]), tableOfFile(
    `import { snakeCase, text } from "drizzle-orm/pg-core";\nexport const users = snakeCase.schema("auth").table("users", { id: text() });`,
  ));
  assert.deepEqual(out, [["auth", "snake_case"]]);
});

test("pgTable.withRLS is a table with row-level security on", async () => {
  const out = await inStep(() => drizzle().findTables(parseFile("src/schema.ts")).map((t) => t.rls), tableOfFile(
    `import { pgTable, text } from "drizzle-orm/pg-core";\nexport const users = pgTable.withRLS("users", { id: text("id") });`,
  ));
  assert.deepEqual(out, [true]);
});

test("a namespace import's pgTable is Drizzle's, and a local pgTable is not", async () => {
  const out = await inStep(() => drizzle().findTables(parseFile("src/schema.ts")).map((t) => t.name), tableOfFile(
    `import * as pg from "drizzle-orm/pg-core";\nexport const users = pg.pgTable("users", { id: pg.text("id") });\nfunction pgTable(n, c) { return c; }\nexport const fake = pgTable("fake", { id: 1 });`,
  ));
  assert.deepEqual(out, ["users"]);
});

const columns = (cols: string, imports = "pgTable, text, integer, serial, uuid, timestamp") =>
  tableOfFile(`import { ${imports} } from "drizzle-orm/pg-core";\nexport const t = pgTable("t", {\n${cols}\n});`);

test("a column gives its key, builder and database name", async () => {
  const out = await inStep(() => columnsIn("src/schema.ts").map((c) => [c.key, c.type, c.dbName]), columns(`emailAddress: text("email_address")`));
  assert.deepEqual(out, [["emailAddress", "text", "email_address"]]);
});

test("a column built with no name has no database name", async () => {
  const out = await inStep(() => columnsIn("src/schema.ts").map((c) => c.dbName), columns(`email: text()`));
  assert.deepEqual(out, [null]);
});

test("constraints and defaults read from the chain", async () => {
  const out = await inStep(
    () => columnsIn("src/schema.ts").map((c) => [c.key, c.methods, c.notNull, c.primaryKey, c.unique, c.hasDefault]),
    columns(`id: uuid("id").primaryKey().defaultRandom(),\nemail: text("email").notNull().unique(),\nbio: text("bio")`),
  );
  assert.deepEqual(out, [
    ["id", ["primaryKey", "defaultRandom"], true, true, false, true],
    ["email", ["notNull", "unique"], true, false, true, false],
    ["bio", [], false, false, false, false],
  ]);
});

test("serial columns and generated identities have a default", async () => {
  const out = await inStep(
    () => columnsIn("src/schema.ts").map((c) => c.hasDefault),
    columns(`id: serial("id"),\nn: integer("n").generatedAlwaysAsIdentity(),\nat: timestamp("at").$defaultFn(() => new Date())`),
  );
  assert.deepEqual(out, [true, true, true]);
});

test("references(() => users.id) gives the foreign key's table and column", async () => {
  const out = await inStep(
    () => columnsIn("src/schema.ts").map((c) => c.references && [c.references.table, c.references.column]),
    columns(`authorId: integer("author_id").references(() => users.id, { onDelete: "cascade" })`),
  );
  assert.deepEqual(out, [["users", "id"]]);
});

test("an enum column names its pgEnum", async () => {
  const out = await inStep(
    () => columnsIn("src/schema.ts").map((c) => [c.type, c.isEnum, c.dbName]),
    tableOfFile(`import { pgTable, pgEnum } from "drizzle-orm/pg-core";\nexport const status = pgEnum("status", ["a", "b"]);\nexport const t = pgTable("t", { status: status("status") });`),
  );
  assert.deepEqual(out, [["status", true, "status"]]);
});

test("columns spread in from a shared object are part of the table", async () => {
  const out = await inStep(
    () => columnsIn("src/schema.ts").map((c) => [c.key, c.viaSpreadNode?.text() ?? null]),
    tableOfFile(`import { pgTable, text, timestamp } from "drizzle-orm/pg-core";\nconst timestamps = { createdAt: timestamp("created_at").defaultNow() };\nexport const t = pgTable("t", { id: text("id"), ...timestamps });`),
  );
  assert.deepEqual(out, [["id", null], ["createdAt", "...timestamps"]]);
});

test("columns from a builders callback read their builder", async () => {
  const out = await inStep(
    () => columnsIn("src/schema.ts").map((c) => [c.key, c.type]),
    tableOfFile(`import { pgTable } from "drizzle-orm/pg-core";\nexport const t = pgTable("t", (c) => ({ id: c.integer().primaryKey(), name: c.text() }));`),
  );
  assert.deepEqual(out, [["id", "integer"], ["name", "text"]]);
});

test("the third argument is in array or object form", async () => {
  const out = await inStep(() => drizzle().findTables(parseFile("src/schema.ts")).map((t) => t.extraConfigForm), tableOfFile(
    `import { pgTable, text, index } from "drizzle-orm/pg-core";
export const a = pgTable("a", { e: text("e") }, (t) => [index("a_e").on(t.e)]);
export const b = pgTable("b", { e: text("e") }, (t) => ({ eIdx: index("b_e").on(t.e) }));
export const c = pgTable("c", { e: text("e") });`,
  ));
  assert.deepEqual(out, ["array", "object", null]);
});

test("a pgEnum of an object takes the object's values", async () => {
  const out = await inStep(() => drizzle().findEnums(parseFile("src/schema.ts")).map((e) => e.values), tableOfFile(
    `import { pgEnum } from "drizzle-orm/pg-core";\nexport const roleEnum = pgEnum("role", { Admin: "admin", User: "user" });`,
  ));
  assert.deepEqual(out, [["admin", "user"]]);
});

test("a pgEnum gives its database name and values", async () => {
  const out = await inStep(() => drizzle().findEnums(parseFile("src/schema.ts")).map((e) => [e.name, e.dbName, e.values]), tableOfFile(
    `import { pgEnum } from "drizzle-orm/pg-core";\nexport const roleEnum = pgEnum("role", ["admin", "user"]);`,
  ));
  assert.deepEqual(out, [["roleEnum", "role", ["admin", "user"]]]);
});

const twoFiles = project({
  "src/schema/users.ts": `import { pgTable, text } from "drizzle-orm/pg-core";\nexport const users = pgTable("app_users", { id: text("id"), email: text("email") });`,
  "src/schema/index.ts": `export * from "./users";`,
  "src/a.ts": `import { users } from "./schema";\nimport * as schema from "./schema";\nexport const x = [users, schema.users, users.email];`,
});

test("tableOf resolves an imported table through a barrel", async () => {
  const out = await inStep(() => {
    const [array] = parseFile("src/a.ts").findAll({ rule: { kind: "array" } });
    return drizzle().tableOf(array!.child(1))?.dbName;
  }, twoFiles);
  assert.equal(out, "app_users");
});

test("tableOf resolves schema.users of a namespace import", async () => {
  const out = await inStep(() => {
    const [array] = parseFile("src/a.ts").findAll({ rule: { kind: "array" } });
    return drizzle().tableOf(array!.child(3))?.dbName;
  }, twoFiles);
  assert.equal(out, "app_users");
});

test("columnOf gives the table and column users.email refers to", async () => {
  const out = await inStep(() => {
    const [array] = parseFile("src/a.ts").findAll({ rule: { kind: "array" } });
    const found = drizzle().columnOf(array!.child(5));
    return [found?.table.name, found?.column.key];
  }, twoFiles);
  assert.deepEqual(out, ["users", "email"]);
});

test("a file whose package.json declares drizzle-orm 0.x throws, naming the range", async () => {
  const error = await errorOf(() => drizzle().findTables(parseFile("src/schema.ts")), project({ "src/schema.ts": `export {};` }, "^0.45.2"));
  assert.match(error, /src\/schema\.ts: this model reads Drizzle ORM 1\.x, but package\.json declares drizzle-orm \^0\.45\.2/);
});

test("a 1.0 prerelease range is 1.x", async () => {
  const out = await inStep(() => drizzle().findTables(parseFile("src/schema.ts")).length, project({ "src/schema.ts": `export {};` }, "^1.0.0-beta.22"));
  assert.equal(out, 0);
});

test("checkVersion: false reads a file on another major", async () => {
  const out = await inStep(() => drizzle({ checkVersion: false }).findTables(parseFile("src/schema.ts")).length, project({
    "src/schema.ts": `import { pgTable, text } from "drizzle-orm/pg-core";\nexport const t = pgTable("t", { id: text("id") });`,
  }, "^0.45.2"));
  assert.equal(out, 1);
});

test("an unknown option throws", async () => {
  const error = await errorOf(() => drizzle({ strict: true } as never), project({}));
  assert.match(error, /drizzle\(\): unknown option `strict`/);
});
