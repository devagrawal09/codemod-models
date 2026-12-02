// Edits on declarative classes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { changesOf, errorOf, project } from "./harness.ts";

const USER = `from sqlalchemy import Column, Integer, String\nfrom sqlalchemy.orm import declarative_base\nBase = declarative_base()\n\nclass User(Base):\n    __tablename__ = "users"\n    id = Column(Integer, primary_key=True)\n    name = Column(String)\n`;

test("addColumn adds an attribute at the end of the class", async () => {
  const out = await changesOf(() => {
    const m = sqlalchemy();
    const root = parseFile("app/models.py");
    commitChanges(m.addColumn(m.findModels(root)[0], "bio", "Column(String)"));
  }, project({ "app/models.py": USER }));
  assert.equal(out["app/models.py"], USER + "    bio = Column(String)\n");
});

test("addColumn throws when the class has the key", async () => {
  const error = await errorOf(() => {
    const m = sqlalchemy();
    return m.addColumn(m.findModels(parseFile("app/models.py"))[0], "name", "Column(String)");
  }, project({ "app/models.py": USER }));
  assert.match(error, /User already has `name`/);
});

test("removeColumn removes a column nothing reads", async () => {
  const out = await changesOf(() => {
    const m = sqlalchemy();
    const user = m.findModels(parseFile("app/models.py"))[0];
    commitChanges(m.removeColumn(user, m.columnsOf(user)[1]));
  }, project({ "app/models.py": USER }));
  assert.equal(out["app/models.py"], USER.replace("    name = Column(String)\n", ""));
});

test("removeColumn throws when the file reads Class.column", async () => {
  const error = await errorOf(() => {
    const m = sqlalchemy();
    const user = m.findModels(parseFile("app/models.py"))[0];
    return m.removeColumn(user, m.columnsOf(user)[1]);
  }, project({ "app/models.py": USER + "\nORDER = User.name\n" }));
  assert.match(error, /`User\.name` still reads the column/);
});

test("setTableName renames __tablename__", async () => {
  const out = await changesOf(() => {
    const m = sqlalchemy();
    commitChanges(m.setTableName(m.findModels(parseFile("app/models.py"))[0], "accounts"));
  }, project({ "app/models.py": USER }));
  assert.equal(out["app/models.py"], USER.replace('"users"', '"accounts"'));
});
