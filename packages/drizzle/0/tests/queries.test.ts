// Relational queries (db.query.x.findMany) and builder queries (db.select()...).
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

const app = (body: string) => project({
  "src/schema.ts": `import { pgTable, text, integer } from "drizzle-orm/pg-core";\nexport const users = pgTable("users", { id: integer("id"), name: text("name") });\nexport const posts = pgTable("posts", { id: integer("id"), authorId: integer("author_id") });`,
  "src/q.ts": `import { db } from "./db";\nimport { users, posts } from "./schema";\nimport { eq, desc, sql } from "drizzle-orm";\n${body}`,
});

test("a relational query gives its method, table key and receiver", async () => {
  const out = await inStep(() => drizzle().findQueries(parseFile("src/q.ts")).map((q) => [q.method, q.table, q.dbNode.text(), q.config]),
    app(`await db.query.users.findFirst();`));
  assert.deepEqual(out, [["findFirst", "users", "db", null]]);
});

test("where is a callback or an SQL expression", async () => {
  const out = await inStep(() => drizzle().findQueries(parseFile("src/q.ts")).map((q) => q.config?.where?.form),
    app(`await db.query.users.findMany({ where: (u, { eq }) => eq(u.id, 1) });\nawait db.query.users.findMany({ where: eq(users.id, 1) });`));
  assert.deepEqual(out, ["callback", "sql"]);
});

test("orderBy is a callback, an array or a single column", async () => {
  const out = await inStep(() => drizzle().findQueries(parseFile("src/q.ts")).map((q) => q.config?.orderBy?.form),
    app(`await db.query.users.findMany({ orderBy: (u, { asc }) => [asc(u.name)] });\nawait db.query.users.findMany({ orderBy: [desc(users.id)] });\nawait db.query.users.findMany({ orderBy: users.name });`));
  assert.deepEqual(out, ["callback", "array", "single"]);
});

test("extras is a callback or an object", async () => {
  const out = await inStep(() => drizzle().findQueries(parseFile("src/q.ts")).map((q) => q.config?.extras?.form),
    app(`await db.query.users.findMany({ extras: (u, { sql }) => ({ n: sql\`1\`.as("n") }) });\nawait db.query.users.findMany({ extras: { n: sql\`1\`.as("n") } });`));
  assert.deepEqual(out, ["callback", "object"]);
});

test("with entries give each relation's nested config", async () => {
  const out = await inStep(() => drizzle().findQueries(parseFile("src/q.ts")).flatMap((q) => q.config!.with.map((w) => [w.name, w.config?.columnsNode?.text() ?? null])),
    app(`await db.query.users.findMany({ with: { posts: { columns: { id: true } }, profile: true } });`));
  assert.deepEqual(out, [["posts", "{ id: true }"], ["profile", null]]);
});

test("a transaction's relational query is found too", async () => {
  const out = await inStep(() => drizzle().findQueries(parseFile("src/q.ts")).map((q) => q.dbNode.text()),
    app(`await db.transaction(async (tx) => tx.query.posts.findMany());`));
  assert.deepEqual(out, ["tx"]);
});

test("a select chain gives its table, methods and where", async () => {
  const out = await inStep(() => drizzle().findBuilderQueries(parseFile("src/q.ts")).map((q) => [q.op, q.table, q.methods, q.whereNode?.text()]),
    app(`await db.select().from(users).where(eq(users.id, 1)).orderBy(desc(users.name));`));
  assert.deepEqual(out, [["select", "users", ["from", "where", "orderBy"], "eq(users.id, 1)"]]);
});

test("joins give their table and condition", async () => {
  const out = await inStep(() => drizzle().findBuilderQueries(parseFile("src/q.ts")).flatMap((q) => q.joins.map((j) => [j.kind, j.tableNode.text(), j.onNode?.text()])),
    app(`await db.select().from(users).leftJoin(posts, eq(posts.authorId, users.id));`));
  assert.deepEqual(out, [["leftJoin", "posts", "eq(posts.authorId, users.id)"]]);
});

test("insert, update, delete and $count name their table", async () => {
  const out = await inStep(() => drizzle().findBuilderQueries(parseFile("src/q.ts")).map((q) => [q.op, q.table]),
    app(`await db.insert(users).values({ id: 1 });\nawait db.update(users).set({ name: "a" });\nawait db.delete(posts);\nawait db.$count(posts);`));
  assert.deepEqual(out, [["insert", "users"], ["update", "users"], ["delete", "posts"], ["count", "posts"]]);
});

test("a builder query on something that isn't a Drizzle table is left out", async () => {
  const out = await inStep(() => drizzle().findBuilderQueries(parseFile("src/q.ts")).length,
    app(`const sq = db.select().from(users).as("sq");\nawait db.select().from(sq);\nawait knex.select().from("users");`));
  assert.equal(out, 1);
});
