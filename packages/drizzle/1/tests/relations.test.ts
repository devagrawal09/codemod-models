// defineRelations(): who relates to whom, through which columns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { errorOf, inStep, project } from "./harness.ts";

const relations = (body: string) => project({
  "src/relations.ts": `import { defineRelations, defineRelationsPart } from "drizzle-orm";\nimport * as schema from "./schema";\n${body}`,
});

test("r.one with from and to gives both sides' columns", async () => {
  const out = await inStep(() => drizzle().findRelations(parseFile("src/relations.ts")).map((r) => [r.kind, r.name, r.source, r.target, r.from.map((c) => `${c.table}.${c.column}`), r.to.map((c) => `${c.table}.${c.column}`)]), relations(
    `export const relations = defineRelations(schema, (r) => ({\n  posts: { author: r.one.users({ from: r.posts.authorId, to: r.users.id }) },\n}));`,
  ));
  assert.deepEqual(out, [["one", "author", "posts", "users", ["posts.authorId"], ["users.id"]]]);
});

test("r.many() with no config has no columns", async () => {
  const out = await inStep(() => drizzle().findRelations(parseFile("src/relations.ts")).map((r) => [r.kind, r.target, r.from, r.configNode]), relations(
    `export const relations = defineRelations(schema, (r) => ({ users: { posts: r.many.posts() } }));`,
  ));
  assert.deepEqual(out, [["many", "posts", [], null]]);
});

test("alias, optional and where are read", async () => {
  const out = await inStep(() => drizzle().findRelations(parseFile("src/relations.ts")).map((r) => [r.alias, r.optional, r.whereNode?.text()]), relations(
    `export const relations = defineRelations(schema, (r) => ({\n  posts: { author: r.one.users({ from: r.posts.authorId, to: r.users.id, alias: "author", optional: false, where: { verified: true } }) },\n}));`,
  ));
  assert.deepEqual(out, [["author", false, "{ verified: true }"]]);
});

test("through gives a many-to-many relation's junction columns", async () => {
  const out = await inStep(() => drizzle().findRelations(parseFile("src/relations.ts")).flatMap((r) => [...r.from, ...r.to].map((c) => c.through && `${c.through.table}.${c.through.column}`)), relations(
    `export const relations = defineRelations(schema, (r) => ({\n  users: { groups: r.many.groups({ from: r.users.id.through(r.usersToGroups.userId), to: r.groups.id.through(r.usersToGroups.groupId) }) },\n}));`,
  ));
  assert.deepEqual(out, ["usersToGroups.userId", "usersToGroups.groupId"]);
});

test("destructured helpers and tables are read too", async () => {
  const out = await inStep(() => drizzle().findRelations(parseFile("src/relations.ts")).map((r) => [r.kind, r.target, r.from.map((c) => c.table)]), relations(
    `export const relations = defineRelations(schema, ({ one, posts, users }) => ({\n  posts: { author: one.users({ from: posts.authorId, to: users.id }) },\n}));`,
  ));
  assert.deepEqual(out, [["one", "users", ["posts"]]]);
});

test("a definition names its api, const, schema and tables", async () => {
  const out = await inStep(() => drizzle().findRelationDefinitions(parseFile("src/relations.ts")).map((d) => [d.api, d.name, d.exported, d.schemaNode.text(), d.tables.map((t) => t.key)]), relations(
    `export const usersPart = defineRelationsPart(schema, (r) => ({ users: { posts: r.many.posts() }, posts: {} }));\nconst all = defineRelations(schema);`,
  ));
  assert.deepEqual(out, [["defineRelationsPart", "usersPart", true, "schema", ["users", "posts"]], ["defineRelations", "all", false, "schema", []]]);
});

test("a defineRelations that isn't drizzle-orm's is not a definition", async () => {
  const out = await inStep(() => drizzle().findRelationDefinitions(parseFile("src/relations.ts")).length, project({
    "src/relations.ts": `import { defineRelations } from "./mine";\nexport const r = defineRelations({}, () => ({}));`,
  }));
  assert.equal(out, 0);
});

test("oppositeOf pairs each relation with the one back", async () => {
  const out = await inStep(() => { const m = drizzle(); return m.findRelations(parseFile("src/relations.ts")).map((r) => [r.name, m.oppositeOf(r)?.name ?? null]); }, relations(
    `export const relations = defineRelations(schema, (r) => ({
  users: { posts: r.many.posts() },
  posts: { author: r.one.users({ from: r.posts.authorId, to: r.users.id }) },
}));`,
  ));
  assert.deepEqual(out, [["posts", "author"], ["author", "posts"]]);
});

test("oppositeOf pairs by alias", async () => {
  const out = await inStep(() => { const m = drizzle(); return m.findRelations(parseFile("src/relations.ts")).filter((r) => r.source === "users").map((r) => [r.name, m.oppositeOf(r)?.name]); }, relations(
    `export const relations = defineRelations(schema, (r) => ({
  users: { authored: r.many.posts({ alias: "author" }), edited: r.many.posts({ alias: "editor" }) },
  posts: {
    author: r.one.users({ from: r.posts.authorId, to: r.users.id, alias: "author" }),
    editor: r.one.users({ from: r.posts.editorId, to: r.users.id, alias: "editor" }),
  },
}));`,
  ));
  assert.deepEqual(out, [["authored", "author"], ["edited", "editor"]]);
});

test("oppositeOf throws when two relations back could pair", async () => {
  const error = await errorOf(() => { const m = drizzle(); return m.findRelations(parseFile("src/relations.ts")).map((r) => m.oppositeOf(r)); }, relations(
    `export const relations = defineRelations(schema, (r) => ({
  users: { posts: r.many.posts() },
  posts: { a: r.one.users({ from: r.posts.a, to: r.users.id }), b: r.one.users({ from: r.posts.b, to: r.users.id }) },
}));`,
  ));
  assert.match(error, /2 relations on posts could pair with users\.posts \(a, b\); give both sides the same alias/);
});
