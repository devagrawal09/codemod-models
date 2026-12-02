// relations(table, ...) → defineRelationsPart(...), and the client's relations.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leftOver, migrates } from "./harness.ts";

const RELATIONS_0 = `import { relations } from "drizzle-orm";
import { users, posts } from "./schema";

export const usersRelations = relations(users, ({ many }) => ({
  posts: many(posts),
}));

export const postsRelations = relations(posts, ({ one }) => ({
  author: one(users, { fields: [posts.authorId], references: [users.id] }),
}));
`;

test("each relations block becomes a part of the same name, with its columns written out", async () => {
  await migrates({ "src/relations.ts": RELATIONS_0 }, {
    "src/relations.ts": `import { defineRelationsPart } from "drizzle-orm";
import { users, posts } from "./schema";

export const usersRelations = defineRelationsPart({ users, posts }, (r) => ({
  users: {
    posts: r.many.posts({ from: r.users.id, to: r.posts.authorId }),
  },
}));

export const postsRelations = defineRelationsPart({ posts, users }, (r) => ({
  posts: {
    author: r.one.users({ from: r.posts.authorId, to: r.users.id, optional: false }),
  },
}));
`,
  });
});

test("a one over nullable fields stays optional", async () => {
  await migrates({
    "src/schema.ts": `import { pgTable, integer } from "drizzle-orm/pg-core";\nexport const users = pgTable("users", { id: integer("id") });\nexport const posts = pgTable("posts", { authorId: integer("author_id") });\n`,
    "src/relations.ts": `import { relations } from "drizzle-orm";\nimport { users, posts } from "./schema";\nexport const postsRelations = relations(posts, ({ one }) => ({ author: one(users, { fields: [posts.authorId], references: [users.id] }) }));\n`,
  }, {
    "src/relations.ts": `import { defineRelationsPart } from "drizzle-orm";\nimport { users, posts } from "./schema";\nexport const postsRelations = defineRelationsPart({ posts, users }, (r) => ({
  posts: {
    author: r.one.users({ from: r.posts.authorId, to: r.users.id }),
  },
}));\n`,
  });
});

test("relationName picks the relation back across files", async () => {
  await migrates({
    "src/schema.ts": `import { pgTable, integer } from "drizzle-orm/pg-core";\nexport const users = pgTable("users", { id: integer("id") });\nexport const posts = pgTable("posts", { authorId: integer("author_id"), editorId: integer("editor_id") });\n`,
    "src/users.ts": `import { relations } from "drizzle-orm";\nimport { users, posts } from "./schema";\nexport const usersRelations = relations(users, ({ many }) => ({ edited: many(posts, { relationName: "editor" }) }));\n`,
    "src/posts.ts": `import { relations } from "drizzle-orm";\nimport { users, posts } from "./schema";
export const postsRelations = relations(posts, ({ one }) => ({
  author: one(users, { fields: [posts.authorId], references: [users.id], relationName: "author" }),
  editor: one(users, { fields: [posts.editorId], references: [users.id], relationName: "editor" }),
}));\n`,
  }, {
    "src/users.ts": `import { defineRelationsPart } from "drizzle-orm";\nimport { users, posts } from "./schema";\nexport const usersRelations = defineRelationsPart({ users, posts }, (r) => ({
  users: {
    edited: r.many.posts({ from: r.users.id, to: r.posts.editorId }),
  },
}));\n`,
  });
});

test("a relation with no fields and nothing back is left with its file, naming it", async () => {
  const left = await leftOver({
    "src/relations.ts": `import { relations } from "drizzle-orm";\nimport { users, posts } from "./schema";\nexport const usersRelations = relations(users, ({ many }) => ({ posts: many(posts) }));\n`,
  });
  assert.equal(left.length, 1);
  assert.match(left[0]!, /src\/relations\.ts:3:\d+: users\.posts has no fields, and posts declares no relation back with them; write its from and to by hand/);
});

test("the client gets every table and the parts its schema brings in", async () => {
  await migrates({
    "src/schema.ts": `${"export * from \"./tables\";\nexport * from \"./relations\";\n"}`,
    "src/tables.ts": `import { pgTable, integer } from "drizzle-orm/pg-core";\nexport const users = pgTable("users", { id: integer("id") });\nexport const posts = pgTable("posts", { authorId: integer("author_id").notNull() });\n`,
    "src/relations.ts": RELATIONS_0.replace(`from "./schema"`, `from "./tables"`),
    "src/db.ts": `import { drizzle } from "drizzle-orm/postgres-js";\nimport postgres from "postgres";\nimport * as schema from "./schema";\n\nexport const db = drizzle(postgres(process.env.DATABASE_URL!), { schema, logger: true });\n`,
  }, {
    "src/db.ts": `import { drizzle } from "drizzle-orm/postgres-js";\nimport postgres from "postgres";\nimport * as schema from "./schema";\nimport { defineRelations } from "drizzle-orm";\n\nexport const db = drizzle({ client: postgres(process.env.DATABASE_URL!), logger: true, relations: { ...defineRelations(schema), ...schema.usersRelations, ...schema.postsRelations } });\n`,
  });
});

test("a schema object of spreads and names brings in the parts it names", async () => {
  await migrates({
    "src/relations.ts": RELATIONS_0,
    "src/db.ts": `import { drizzle } from "drizzle-orm/node-postgres";\nimport * as tables from "./schema";\nimport { usersRelations } from "./relations";\n\nexport const db = drizzle(process.env.DATABASE_URL!, { schema: { ...tables, usersRelations } });\n`,
  }, {
    "src/db.ts": `import { drizzle } from "drizzle-orm/node-postgres";\nimport * as tables from "./schema";\nimport { usersRelations } from "./relations";\nimport { defineRelations } from "drizzle-orm";\n\nexport const db = drizzle(process.env.DATABASE_URL!, { relations: { ...defineRelations({ ...tables, usersRelations }), ...usersRelations } });\n`,
  });
});

test("a client with tables and no relations still gets db.query", async () => {
  await migrates({
    "src/db.ts": `import { drizzle } from "drizzle-orm/postgres-js";\nimport * as schema from "./schema";\nexport const db = drizzle({ connection: process.env.DATABASE_URL!, schema });\n`,
  }, {
    "src/db.ts": `import { drizzle } from "drizzle-orm/postgres-js";\nimport * as schema from "./schema";\nimport { defineRelations } from "drizzle-orm";\nexport const db = drizzle({ connection: process.env.DATABASE_URL!, relations: defineRelations(schema) });\n`,
  });
});

test("drizzle(client) without config takes the client in a config", async () => {
  await migrates({
    "src/db.ts": `import { drizzle } from "drizzle-orm/node-postgres";\nimport { Pool } from "pg";\nexport const db = drizzle(new Pool());\n`,
  }, {
    "src/db.ts": `import { drizzle } from "drizzle-orm/node-postgres";\nimport { Pool } from "pg";\nexport const db = drizzle({ client: new Pool() });\n`,
  });
});
