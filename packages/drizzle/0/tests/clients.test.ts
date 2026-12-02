// drizzle(): the database client and its config.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

const db = (body: string, module = "drizzle-orm/postgres-js") => project({
  "src/db.ts": `import { drizzle } from "${module}";\nimport postgres from "postgres";\nimport * as schema from "./schema";\n${body}`,
});
test("drizzle(client, { schema }) is positional, with the driver client and the schema", async () => {
  const out = await inStep(() => drizzle().findClients(parseFile("src/db.ts")).map((c) => [c.module, c.form, c.clientNode?.text(), c.schemaNode?.text(), c.name]),
    db(`export const db = drizzle(postgres(process.env.DATABASE_URL!), { schema });`));
  assert.deepEqual(out, [["drizzle-orm/postgres-js", "positional", "postgres(process.env.DATABASE_URL!)", "schema", "db"]]);
});

test("drizzle(url) takes a connection string, not a client", async () => {
  const out = await inStep(() => drizzle().findClients(parseFile("src/db.ts")).map((c) => [c.connectionNode?.text(), c.clientNode]),
    db(`export const db = drizzle(process.env.DATABASE_URL!);`));
  assert.deepEqual(out, [["process.env.DATABASE_URL!", null]]);
});

test("drizzle({ client, casing }) is the config form and gives the casing", async () => {
  const out = await inStep(() => drizzle().findClients(parseFile("src/db.ts")).map((c) => [c.form, c.clientNode?.text(), c.casing]),
    db(`const client = postgres("");\nexport const db = drizzle({ client, casing: "snake_case" });`));
  assert.deepEqual(out, [["config", "client", "snake_case"]]);
});

test("drizzle.mock() is a client with no driver", async () => {
  const out = await inStep(() => drizzle().findClients(parseFile("src/db.ts")).map((c) => [c.form, c.schemaNode?.text()]),
    db(`export const db = drizzle.mock({ schema });`));
  assert.deepEqual(out, [["mock", "schema"]]);
});

test("each driver entry point is read", async () => {
  const out = await inStep(() => drizzle().findClients(parseFile("src/db.ts")).map((c) => c.module),
    db(`export const db = drizzle(process.env.URL!);`, "drizzle-orm/node-postgres"));
  assert.deepEqual(out, ["drizzle-orm/node-postgres"]);
});
