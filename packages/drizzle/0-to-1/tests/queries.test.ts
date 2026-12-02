// db.query configs: where, orderBy and extras in their 1.x forms.
import { test } from "node:test";
import { migrates } from "./harness.ts";

const DB = `import { drizzle } from "drizzle-orm/postgres-js";\nimport * as schema from "./schema";\nexport const db = drizzle({ connection: "", schema });\n`;

function query(body: string, imports = ""): string {
  return `${imports}import { db } from "./db";\n${body}\n`;
}

test("eq, isNull and inArray under and() become one object filter", async () => {
  await migrates({
    "src/db.ts": DB,
    "src/q.ts": query(`export const live = db.query.users.findMany({ where: and(eq(users.name, "ada"), isNull(users.deletedAt), inArray(users.id, ids)) });`, `import { and, eq, inArray, isNull } from "drizzle-orm";\nimport { users } from "./schema";\n`),
  }, {
    "src/q.ts": query(`export const live = db.query.users.findMany({ where: { name: "ada", deletedAt: { isNull: true }, id: { in: ids } } });`, `import { and, eq, inArray, isNull } from "drizzle-orm";\nimport { users } from "./schema";\n`),
  });
});

test("the callback form reads the operators it is given", async () => {
  await migrates({
    "src/db.ts": DB,
    "src/q.ts": query(`export const one = db.query.users.findFirst({ where: (u, { eq, or }) => or(eq(u.id, id), eq(u.name, "ada")) });`),
  }, {
    "src/q.ts": query(`export const one = db.query.users.findFirst({ where: { OR: [{ id: { eq: id } }, { name: "ada" }] } });`),
  });
});

test("a value that isn't a literal stays under eq, since an object would read as a filter", async () => {
  await migrates({
    "src/db.ts": DB,
    "src/q.ts": query(`export const f = (since: Date) => db.query.users.findMany({ where: (u, { eq }) => eq(u.deletedAt, since) });`),
  }, {
    "src/q.ts": query(`export const f = (since: Date) => db.query.users.findMany({ where: { deletedAt: { eq: since } } });`),
  });
});

test("not() and a column filtered twice become NOT and AND", async () => {
  await migrates({
    "src/db.ts": DB,
    "src/q.ts": query(`export const q = db.query.users.findMany({ where: (u, { and, gt, lt, not, eq }) => and(gt(u.id, 1), lt(u.id, 9), not(eq(u.name, "x"))) });`),
  }, {
    "src/q.ts": query(`export const q = db.query.users.findMany({ where: { AND: [{ id: { gt: 1 } }, { id: { lt: 9 } }, { NOT: { name: "x" } }] } });`),
  });
});

test("a condition with no object form keeps its callback under RAW", async () => {
  await migrates({
    "src/db.ts": DB,
    "src/q.ts": query("export const q = db.query.users.findMany({ where: (u, { sql }) => sql`lower(${u.name}) = 'ada'` });"),
  }, {
    "src/q.ts": query("export const q = db.query.users.findMany({ where: { RAW: (u, { sql }) => sql`lower(${u.name}) = 'ada'` } });"),
  });
});

test("an orderBy list of columns becomes an object", async () => {
  await migrates({
    "src/db.ts": DB,
    "src/q.ts": query(`export const q = db.query.users.findMany({ orderBy: [desc(users.id), users.name] });`, `import { desc } from "drizzle-orm";\nimport { users } from "./schema";\n`),
  }, {
    "src/q.ts": query(`export const q = db.query.users.findMany({ orderBy: { id: "desc", name: "asc" } });`, `import { desc } from "drizzle-orm";\nimport { users } from "./schema";\n`),
  });
});

test("an orderBy callback stays as it is", async () => {
  const q = query(`export const q = db.query.users.findMany({ orderBy: (u, { desc }) => [desc(u.id)] });`);
  await migrates({ "src/db.ts": DB, "src/q.ts": q }, { "src/q.ts": q });
});

test("extras drop .as() and a callback splits into one per key", async () => {
  await migrates({
    "src/db.ts": DB,
    "src/q.ts": query("export const q = db.query.users.findMany({ extras: (u, { sql }) => ({ lower: sql`lower(${u.name})`.as(\"lower\") }) });"),
  }, {
    "src/q.ts": query("export const q = db.query.users.findMany({ extras: { lower: (u, { sql }) => sql`lower(${u.name})` } });"),
  });
});

test("a nested with reads its filter against the table the relation points to", async () => {
  await migrates({
    "src/db.ts": DB,
    "src/relations.ts": `import { relations } from "drizzle-orm";\nimport { users, posts } from "./schema";\nexport const usersRelations = relations(users, ({ many }) => ({ posts: many(posts) }));\nexport const postsRelations = relations(posts, ({ one }) => ({ author: one(users, { fields: [posts.authorId], references: [users.id] }) }));\n`,
    "src/q.ts": query(`export const q = db.query.users.findMany({ with: { posts: { where: eq(posts.title, "hi"), orderBy: [desc(posts.id)] } } });`, `import { desc, eq } from "drizzle-orm";\nimport { posts } from "./schema";\n`),
  }, {
    "src/q.ts": query(`export const q = db.query.users.findMany({ with: { posts: { where: { title: "hi" }, orderBy: { id: "desc" } } } });`, `import { desc, eq } from "drizzle-orm";\nimport { posts } from "./schema";\n`),
  });
});
