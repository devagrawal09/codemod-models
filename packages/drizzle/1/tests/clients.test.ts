// drizzle(): the database client and its config.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

const db = (body: string, module = "drizzle-orm/postgres-js") => project({
  "src/db.ts": `import { drizzle } from "${module}";\nimport postgres from "postgres";\nimport { relations } from "./relations";\n${body}`,
});

test("drizzle({ client, relations }) is the config form, with the driver client and the relations", async () => {
  const out = await inStep(() => drizzle().findClients(parseFile("src/db.ts")).map((c) => [c.module, c.form, c.clientNode?.text(), c.relationsNode?.text(), c.name]),
    db(`const queryClient = postgres(process.env.DATABASE_URL!);\nexport const db = drizzle({ client: queryClient, relations });`));
  assert.deepEqual(out, [["drizzle-orm/postgres-js", "config", "queryClient", "relations", "db"]]);
});

test("drizzle({ connection }) gives the connection", async () => {
  const out = await inStep(() => drizzle().findClients(parseFile("src/db.ts")).map((c) => [c.connectionNode?.text(), c.clientNode]),
    db(`export const db = drizzle({ connection: { url: process.env.DATABASE_URL! } });`));
  assert.deepEqual(out, [["{ url: process.env.DATABASE_URL! }", null]]);
});

test("drizzle(url, config) is the url form", async () => {
  const out = await inStep(() => drizzle().findClients(parseFile("src/db.ts")).map((c) => [c.form, c.connectionNode?.text(), c.relationsNode?.text()]),
    db(`export const db = drizzle(process.env.DATABASE_URL!, { relations });`));
  assert.deepEqual(out, [["url", "process.env.DATABASE_URL!", "relations"]]);
});

test("drizzle.mock() is a client with no driver", async () => {
  const out = await inStep(() => drizzle().findClients(parseFile("src/db.ts")).map((c) => [c.form, c.relationsNode?.text()]),
    db(`export const db = drizzle.mock({ relations });`));
  assert.deepEqual(out, [["mock", "relations"]]);
});

test("each driver entry point is read", async () => {
  const out = await inStep(() => drizzle().findClients(parseFile("src/db.ts")).map((c) => c.module),
    db(`export const db = drizzle(process.env.URL!);`, "drizzle-orm/node-postgres"));
  assert.deepEqual(out, ["drizzle-orm/node-postgres"]);
});
