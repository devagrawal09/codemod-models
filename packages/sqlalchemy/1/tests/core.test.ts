// Core: tables, metadata, statements, case.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

const file = (body: string) => project({ "app/core.py": body });

test("a Table reads its name, metadata, columns, schema and autoload", async () => {
  const out = await inStep(() => sqlalchemy().findTables(parseFile("app/core.py")).map((t) => [t.name, nodeText(t.nameNode), nodeText(t.metadataNode), t.columns.map((c) => [c.name, c.typeName]), t.schema, t.autoload]), file(
    `from sqlalchemy import Table, Column, Integer, String, MetaData\nmeta = MetaData()\nusers = Table("users", meta, Column("id", Integer, primary_key=True), Column("name", String), schema="app")\nlegacy = Table("legacy", meta, autoload=True)\n`,
  ));
  assert.deepEqual(out, [
    ["users", "users", "meta", [["id", "Integer"], ["name", "String"]], "app", false],
    ["legacy", "legacy", "meta", [], null, true],
  ]);
});

test("MetaData reads bind= and the positional bind", async () => {
  const out = await inStep(() => sqlalchemy().findMetadata(parseFile("app/core.py")).map((m) => [nodeText(m.nameNode), nodeText(m.bindNode)]), file(
    `from sqlalchemy import MetaData\na = MetaData(bind=engine)\nb = MetaData(engine)\nc = MetaData(schema="x")\n`,
  ));
  assert.deepEqual(out, [["a", "engine"], ["b", "engine"], ["c", null]]);
});

test("select() in the 1.x list form, the function form and as a table method", async () => {
  const out = await inStep(() => sqlalchemy().findStatements(parseFile("app/core.py")).map((s) => [s.kind, s.form, s.columnNodes.map((c) => c.text()), s.chain.map((c) => c.method)]), file(
    `from sqlalchemy import select, Table, MetaData\nusers = Table("users", MetaData())\na = select([users.c.id, users.c.name], users.c.id > 5)\nb = select(users.c.id).where(users.c.id == 1).order_by(users.c.id)\nc = users.select()\n`,
  ));
  assert.deepEqual(out, [
    ["select", "list", ["users.c.id", "users.c.name"], []],
    ["select", "function", ["users.c.id"], ["where", "order_by"]],
    ["select", "method", [], []],
  ]);
});

test("the list form keeps the positional whereclause as an extra argument", async () => {
  const out = await inStep(() => sqlalchemy().findStatements(parseFile("app/core.py")).map((s) => s.extraNodes.map((n) => n.text())), file(
    `from sqlalchemy import select\nselect([t.c.id], t.c.id > 5)\n`,
  ));
  assert.deepEqual(out, [["t.c.id > 5"]]);
});

test("insert, update, delete and text are statements, and text keeps its SQL", async () => {
  const out = await inStep(() => sqlalchemy().findStatements(parseFile("app/core.py")).map((s) => [s.kind, s.sql]), file(
    `from sqlalchemy import insert, update, delete, text\ninsert(users)\nupdate(users).values(name="x")\ndelete(users)\ntext("SELECT 1")\n`,
  ));
  assert.deepEqual(out, [["insert", null], ["update", null], ["delete", null], ["text", "SELECT 1"]]);
});

test("Model.__table__.insert() is an insert on that table", async () => {
  const out = await inStep(() => sqlalchemy().findStatements(parseFile("app/core.py")).map((s) => [s.kind, s.form, nodeText(s.tableNode)]), file(
    `import sqlalchemy\nUser.__table__.insert()\n`,
  ));
  assert.deepEqual(out, [["insert", "method", "User.__table__"]]);
});

test("a method named select on something else isn't a statement", async () => {
  const out = await inStep(() => sqlalchemy().findStatements(parseFile("app/core.py")).length, file(`import sqlalchemy\nwidget.select()\n`));
  assert.equal(out, 0);
});

test("case() in the 1.x list form, the positional form and the dict form", async () => {
  const out = await inStep(() => sqlalchemy().findCases(parseFile("app/core.py")).map((c) => [c.form, c.whenNodes.length, nodeText(c.elseNode)]), file(
    `from sqlalchemy import case\ncase([(a == 1, "one"), (a == 2, "two")], else_="many")\ncase((a == 1, "one"))\ncase({1: "one"}, value=a)\n`,
  ));
  assert.deepEqual(out, [["list", 2, '"many"'], ["positional", 1, null], ["dict", 1, null]]);
});
