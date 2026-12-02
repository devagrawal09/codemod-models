// Edits to tables. They return edits; the caller commits them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { changesOf, errorOf, project } from "./harness.ts";

const schema = (body: string, extra: Record<string, string> = {}) => project({
  "src/schema.ts": `import { pgTable, text, index, timestamp } from "drizzle-orm/pg-core";\n${body}`,
  ...extra,
});

test("extraConfigToArray turns the object form into an array of its values", async () => {
  const changes = await changesOf(() => { const m = drizzle(); commitChanges(m.findTables(parseFile("src/schema.ts")).flatMap((t) => m.extraConfigToArray(t))); },
    schema(`export const users = pgTable("users", { email: text("email") }, (t) => ({\n  emailIdx: index("email_idx").on(t.email),\n}));`));
  assert.match(changes["src/schema.ts"]!, /\(t\) => \[index\("email_idx"\)\.on\(t\.email\)\]/);
});

test("extraConfigToArray leaves the array form alone", async () => {
  const changes = await changesOf(() => { const m = drizzle(); commitChanges(m.findTables(parseFile("src/schema.ts")).flatMap((t) => m.extraConfigToArray(t))); },
    schema(`export const users = pgTable("users", { email: text("email") }, (t) => [index("email_idx").on(t.email)]);`));
  assert.deepEqual(changes, {});
});

test("addColumn adds the column at the end of the table", async () => {
  const changes = await changesOf(() => { const m = drizzle(); const [t] = m.findTables(parseFile("src/schema.ts")); commitChanges(m.addColumn(t!, "bio", `text("bio")`)); },
    schema(`export const users = pgTable("users", {\n  email: text("email"),\n});`));
  assert.equal(changes["src/schema.ts"], `import { pgTable, text, index, timestamp } from "drizzle-orm/pg-core";\nexport const users = pgTable("users", {\n  email: text("email"),\n  bio: text("bio"),\n});`);
});

test("addColumn on a one-line table writes the comma itself", async () => {
  const changes = await changesOf(() => { const m = drizzle(); const [t] = m.findTables(parseFile("src/schema.ts")); commitChanges(m.addColumn(t!, "bio", `text("bio")`)); },
    schema(`export const users = pgTable("users", { email: text("email") });`));
  assert.equal(changes["src/schema.ts"], `import { pgTable, text, index, timestamp } from "drizzle-orm/pg-core";\nexport const users = pgTable("users", { email: text("email"), bio: text("bio") });`);
});

test("addColumn throws when the table has that column", async () => {
  const error = await errorOf(() => { const m = drizzle(); const [t] = m.findTables(parseFile("src/schema.ts")); m.addColumn(t!, "email", `text()`); },
    schema(`export const users = pgTable("users", { email: text("email") });`));
  assert.match(error, /src\/schema\.ts:2:\d+: users already has a column `email`/);
});

test("removeColumn removes an unused column", async () => {
  const changes = await changesOf(() => { const m = drizzle(); const [t] = m.findTables(parseFile("src/schema.ts")); commitChanges(m.removeColumn(t!, m.columnsOf(t!)[1]!)); },
    schema(`export const users = pgTable("users", {\n  email: text("email"),\n  bio: text("bio"),\n});`));
  assert.doesNotMatch(changes["src/schema.ts"]!, /bio/);
});

test("removeColumn throws where code still reads the column", async () => {
  const error = await errorOf(() => { const m = drizzle(); const [t] = m.findTables(parseFile("src/schema.ts")); m.removeColumn(t!, m.columnsOf(t!)[1]!); },
    schema(`export const users = pgTable("users", { email: text("email"), bio: text("bio") });`, {
      "src/q.ts": `import { users } from "./schema";\nexport const c = users.bio;`,
    }));
  assert.match(error, /src\/q\.ts:2:\d+: `users\.bio` still reads the column/);
});

test("removeColumn throws for a column from a shared spread", async () => {
  const error = await errorOf(() => { const m = drizzle(); const [t] = m.findTables(parseFile("src/schema.ts")); m.removeColumn(t!, m.columnsOf(t!)[1]!); },
    schema(`const timestamps = { createdAt: timestamp("created_at") };\nexport const users = pgTable("users", { email: text("email"), ...timestamps });`));
  assert.match(error, /`createdAt` comes from `\.\.\.timestamps`, shared with other tables/);
});

test("setTableDbName renames the table in the database and keeps its const", async () => {
  const changes = await changesOf(() => { const m = drizzle(); const [t] = m.findTables(parseFile("src/schema.ts")); commitChanges(m.setTableDbName(t!, "app_users")); },
    schema(`export const users = pgTable("users", { email: text("email") });`));
  assert.match(changes["src/schema.ts"]!, /export const users = pgTable\("app_users"/);
});
