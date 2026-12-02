// relations(): who relates to whom, through which columns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { errorOf, inStep, project } from "./harness.ts";

const relations = (body: string) => project({
  "src/relations.ts": `import { relations } from "drizzle-orm";\nimport { users, posts } from "./schema";\n${body}`,
});

test("one() with fields and references gives the foreign key's columns", async () => {
  const out = await inStep(() => drizzle().findRelations(parseFile("src/relations.ts")).map((r) => [r.kind, r.name, r.source, r.target, r.fields, r.references]), relations(
    `export const postsRelations = relations(posts, ({ one }) => ({\n  author: one(users, { fields: [posts.authorId], references: [users.id] }),\n}));`,
  ));
  assert.deepEqual(out, [["one", "author", "posts", "users", ["authorId"], ["id"]]]);
});

test("many() gives its target and no columns", async () => {
  const out = await inStep(() => drizzle().findRelations(parseFile("src/relations.ts")).map((r) => [r.kind, r.name, r.target, r.fields]), relations(
    `export const usersRelations = relations(users, ({ many }) => ({ posts: many(posts) }));`,
  ));
  assert.deepEqual(out, [["many", "posts", "posts", []]]);
});

test("relationName pairs the two sides of a relation", async () => {
  const out = await inStep(() => drizzle().findRelations(parseFile("src/relations.ts")).map((r) => r.relationName), relations(
    `export const usersRelations = relations(users, ({ many }) => ({ authored: many(posts, { relationName: "author" }) }));`,
  ));
  assert.deepEqual(out, ["author"]);
});

test("renamed and member helpers are read too", async () => {
  const out = await inStep(() => drizzle().findRelations(parseFile("src/relations.ts")).map((r) => [r.kind, r.name]), relations(
    `export const a = relations(users, ({ many: hasMany }) => ({ posts: hasMany(posts) }));\nexport const b = relations(posts, (h) => ({ author: h.one(users) }));`,
  ));
  assert.deepEqual(out, [["many", "posts"], ["one", "author"]]);
});

test("a relations block names its const and whether it is exported", async () => {
  const out = await inStep(() => drizzle().findRelationBlocks(parseFile("src/relations.ts")).map((b) => [b.name, b.exported, b.source, b.relations.length]), relations(
    `export const usersRelations = relations(users, ({ many }) => ({ posts: many(posts) }));\nconst postsRelations = relations(posts, () => ({}));`,
  ));
  assert.deepEqual(out, [["usersRelations", true, "users", 1], ["postsRelations", false, "posts", 0]]);
});

test("a relations function that isn't drizzle-orm's is not a relations block", async () => {
  const out = await inStep(() => drizzle().findRelationBlocks(parseFile("src/relations.ts")).length, project({
    "src/relations.ts": `import { relations } from "./my-orm";\nexport const r = relations(users, ({ many }) => ({ posts: many(posts) }));`,
  }));
  assert.equal(out, 0);
});

const blog = (relationsBody: string) => project({
  "src/schema.ts": `import { pgTable, integer } from "drizzle-orm/pg-core";\nexport const users = pgTable("users", { id: integer("id") });\nexport const posts = pgTable("posts", { id: integer("id"), authorId: integer("author_id"), editorId: integer("editor_id") });`,
  "src/users.relations.ts": `import { relations } from "drizzle-orm";\nimport { users, posts } from "./schema";\n${relationsBody}`,
  "src/posts.relations.ts": `import { relations } from "drizzle-orm";\nimport { users, posts } from "./schema";
export const postsRelations = relations(posts, ({ one }) => ({
  author: one(users, { fields: [posts.authorId], references: [users.id], relationName: "author" }),
  editor: one(users, { fields: [posts.editorId], references: [users.id], relationName: "editor" }),
}));`,
});

test("oppositeOf finds the other side by relationName, in another file", async () => {
  const out = await inStep(() => {
    const m = drizzle();
    return m.findRelations(parseFile("src/users.relations.ts")).map((r) => [r.name, m.oppositeOf(r)?.name ?? null]);
  }, blog(`export const usersRelations = relations(users, ({ many }) => ({\n  authored: many(posts, { relationName: "author" }),\n  edited: many(posts, { relationName: "editor" }),\n}));`));
  assert.deepEqual(out, [["authored", "author"], ["edited", "editor"]]);
});

test("oppositeOf throws when two relations could pair", async () => {
  const error = await errorOf(() => {
    const m = drizzle();
    return m.findRelations(parseFile("src/users.relations.ts")).map((r) => m.oppositeOf(r));
  }, project({
    "src/schema.ts": `import { pgTable, integer } from "drizzle-orm/pg-core";\nexport const users = pgTable("users", { id: integer("id") });\nexport const posts = pgTable("posts", { a: integer("a"), b: integer("b") });`,
    "src/users.relations.ts": `import { relations } from "drizzle-orm";\nimport { users, posts } from "./schema";
export const usersRelations = relations(users, ({ many }) => ({ posts: many(posts) }));
export const postsRelations = relations(posts, ({ one }) => ({
  a: one(users, { fields: [posts.a], references: [users.id] }),
  b: one(users, { fields: [posts.b], references: [users.id] }),
}));`,
  }));
  assert.match(error, /2 relations on posts point back to users \(a, b\); give both sides the same relationName/);
});

test("oppositeOf is null when the other table declares nothing back", async () => {
  const out = await inStep(() => {
    const m = drizzle();
    return m.findRelations(parseFile("src/users.relations.ts")).map((r) => m.oppositeOf(r));
  }, blog(`export const usersRelations = relations(users, ({ many }) => ({ reviewed: many(posts, { relationName: "reviewer" }) }));`));
  assert.deepEqual(out, [null]);
});
