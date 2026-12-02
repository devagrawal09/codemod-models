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

test("where is an object filter, with its RAW escape hatch", async () => {
  const out = await inStep(() => drizzle().findQueries(parseFile("src/q.ts")).map((q) => [q.config?.where?.form, q.config?.where?.rawNode?.text() ?? null]),
    app(`await db.query.users.findMany({ where: { id: 1, name: { like: "a%" } } });\nawait db.query.users.findMany({ where: { RAW: (t, { eq }) => eq(t.id, 1) } });\nconst filter = { id: 1 };\nawait db.query.users.findMany({ where: filter });`));
  assert.deepEqual(out, [["object", null], ["object", "(t, { eq }) => eq(t.id, 1)"], ["expression", null]]);
});

test("orderBy is a callback or an object", async () => {
  const out = await inStep(() => drizzle().findQueries(parseFile("src/q.ts")).map((q) => q.config?.orderBy?.form),
    app(`await db.query.users.findMany({ orderBy: (t, { asc }) => [asc(t.name)] });\nawait db.query.users.findMany({ orderBy: { id: "desc" } });`));
  assert.deepEqual(out, ["callback", "object"]);
});

test("extras give each name's SQL or callback", async () => {
  const out = await inStep(() => drizzle().findQueries(parseFile("src/q.ts")).flatMap((q) => q.config!.extras!.entries.map((e) => [e.name, e.form])),
    app(`await db.query.users.findMany({ extras: { one: sql\`1\`, upper: (t, { sql }) => sql\`upper(\${t.name})\` } });`));
  assert.deepEqual(out, [["one", "sql"], ["upper", "callback"]]);
});

test("with entries give each relation's nested config", async () => {
  const out = await inStep(() => drizzle().findQueries(parseFile("src/q.ts")).flatMap((q) => q.config!.with.map((w) => [w.name, w.config?.where?.form ?? null])),
    app(`await db.query.users.findMany({ with: { posts: { where: { id: { gt: 1 } } }, profile: true } });`));
  assert.deepEqual(out, [["posts", "object"], ["profile", null]]);
});

test("a select chain gives its table, methods and where", async () => {
  const out = await inStep(() => drizzle().findBuilderQueries(parseFile("src/q.ts")).map((q) => [q.op, q.table, q.methods, q.whereNode?.text()]),
    app(`await db.select().from(users).where(eq(users.id, 1)).orderBy(desc(users.name));`));
  assert.deepEqual(out, [["select", "users", ["from", "where", "orderBy"], "eq(users.id, 1)"]]);
});

test("insert, update, delete and $count name their table", async () => {
  const out = await inStep(() => drizzle().findBuilderQueries(parseFile("src/q.ts")).map((q) => [q.op, q.table]),
    app(`await db.insert(users).values({ id: 1 });\nawait db.update(users).set({ name: "a" });\nawait db.delete(posts);\nawait db.$count(posts);`));
  assert.deepEqual(out, [["insert", "users"], ["update", "users"], ["delete", "posts"], ["count", "posts"]]);
});
