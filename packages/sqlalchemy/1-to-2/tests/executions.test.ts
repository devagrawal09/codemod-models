// Executions: string SQL, parameters, engine execution, and 1.x autocommit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leftOver, migrate, migrates } from "./harness.ts";

const ENGINE = `from sqlalchemy import create_engine, text\nfrom sqlalchemy.orm import Session\n\nengine = create_engine("sqlite://")\n`;
const file = (body: string) => ({ "app/run.py": `${ENGINE}\n\n${body}` });

test("a session executing a SQL string executes text() of it", async () => {
  await migrates(file(`def ping(session: Session):\n    session.execute("SELECT 1")\n`), file(`def ping(session: Session):\n    session.execute(text("SELECT 1"))\n`));
});

test("a file without text imported gets the import", async () => {
  const run = await migrate({ "app/run.py": `from sqlalchemy.orm import Session\n\n\ndef ping(session: Session):\n    session.execute("SELECT 1")\n` });
  assert.equal(run.files["app/run.py"], `from sqlalchemy.orm import Session\nfrom sqlalchemy import text\n\n\ndef ping(session: Session):\n    session.execute(text("SELECT 1"))\n`);
});

test("a connection executing SQL with driver-style parameters runs it with exec_driver_sql()", async () => {
  await migrates(
    file(`with engine.connect() as conn:\n    conn.execute("SELECT * FROM users WHERE id = %s", (5,))\n`),
    file(`with engine.connect() as conn:\n    conn.exec_driver_sql("SELECT * FROM users WHERE id = %s", (5,))\n`),
  );
});

test("parameters given as keyword arguments become one dict", async () => {
  await migrates(
    file(`with engine.connect() as conn:\n    conn.execute(text("SELECT :a, :b"), a=1, b=2)\n`),
    file(`with engine.connect() as conn:\n    conn.execute(text("SELECT :a, :b"), {"a": 1, "b": 2})\n`),
  );
});

test("several parameter dicts become a list", async () => {
  await migrates(
    file(`with engine.begin() as conn:\n    conn.execute(text("INSERT INTO t VALUES (:a)"), {"a": 1}, {"a": 2})\n`),
    file(`with engine.begin() as conn:\n    conn.execute(text("INSERT INTO t VALUES (:a)"), [{"a": 1}, {"a": 2}])\n`),
  );
});

test("engine.execute() in its own statement runs in an engine.begin() block", async () => {
  await migrates(file(`def clear(table):\n    engine.execute(table.delete())\n`), file(`def clear(table):\n    with engine.begin() as conn:\n        conn.execute(table.delete())\n`));
});

test("engine.execute() whose result is read in the same statement moves with the statement", async () => {
  await migrates(
    file(`def names():\n    rows = engine.execute(text("SELECT name FROM users")).fetchall()\n    return rows\n`),
    file(`def names():\n    with engine.begin() as conn:\n        rows = conn.execute(text("SELECT name FROM users")).fetchall()\n    return rows\n`),
  );
});

test("engine.execute() whose result is kept is left for you", async () => {
  const left = await leftOver(file(`def names():\n    result = engine.execute(text("SELECT name FROM users"))\n    return result\n`));
  assert.match(left.join("\n"), /^app\/run\.py:8:14: `engine\.execute\(\)` is gone in 2\.0, and its result is kept/);
});

test("engine.execute() iterated by a list comprehension moves with the whole statement", async () => {
  await migrates(
    file(`def dump():\n    result = {\n        "rows": [dict(row) for row in engine.execute("SELECT * FROM users").fetchall()],\n    }\n    return result\n`),
    file(`def dump():\n    with engine.begin() as conn:\n        result = {\n            "rows": [dict(row._mapping) for row in conn.execute(text("SELECT * FROM users")).fetchall()],\n        }\n    return result\n`),
  );
});

test("a for loop over engine.execute() runs inside the engine.begin() block", async () => {
  await migrates(
    file(`def show(q):\n    for row in engine.execute(q):\n        print(row)\n`),
    file(`def show(q):\n    with engine.begin() as conn:\n        for row in conn.execute(q):\n            print(row)\n`),
  );
});

test("an engine execution of a SQL string that is left adds no text import", async () => {
  const run = await migrate({ "app/run.py": `from sqlalchemy import create_engine\n\nengine = create_engine("sqlite://")\n\n\ndef names():\n    return engine.execute("SELECT name FROM users")\n` });
  assert.equal(run.files["app/run.py"], `from sqlalchemy import create_engine\n\nengine = create_engine("sqlite://")\n\n\ndef names():\n    return engine.execute("SELECT name FROM users")\n`);
  assert.match((run.output as { leftForYou: string[] }).leftForYou.join("\n"), /its result is kept past this statement/);
});

test("engine.table_names() and has_table() go through inspect()", async () => {
  await migrates(
    { "app/run.py": `from sqlalchemy import create_engine\n\nengine = create_engine("sqlite://")\nnames = engine.table_names()\nhas = engine.has_table("users")\n` },
    { "app/run.py": `from sqlalchemy import create_engine\nfrom sqlalchemy import inspect\n\nengine = create_engine("sqlite://")\nnames = inspect(engine).get_table_names()\nhas = inspect(engine).has_table("users")\n` },
  );
});

test("a bound statement's execute() is left for you", async () => {
  const left = await leftOver({ "app/run.py": `from sqlalchemy import select\nfrom app.models import User\n\nrows = select(User.id).execute()\n` });
  assert.match(left.join("\n"), /^app\/run\.py:4:8: .*runs on the engine its metadata was bound to/);
});

test("a connect() block that writes without committing begins a transaction instead", async () => {
  await migrates(
    file(`def add(users):\n    with engine.connect() as conn:\n        conn.execute(users.insert(), {"name": "a"})\n`),
    file(`def add(users):\n    with engine.begin() as conn:\n        conn.execute(users.insert(), {"name": "a"})\n`),
  );
});

test("a connect() block that writes SQL text without committing begins a transaction instead", async () => {
  await migrates(
    file(`with engine.connect() as conn:\n    conn.execute(text("DELETE FROM users"))\n`),
    file(`with engine.begin() as conn:\n    conn.execute(text("DELETE FROM users"))\n`),
  );
});

test("a connect() block that only reads stays a connect() block", async () => {
  await migrates(
    file(`with engine.connect() as conn:\n    rows = conn.execute(text("SELECT 1")).fetchall()\n`),
    file(`with engine.connect() as conn:\n    rows = conn.execute(text("SELECT 1")).fetchall()\n`),
  );
});

test("a connect() block that begins its own transaction stays a connect() block", async () => {
  await migrates(
    file(`with engine.connect() as conn:\n    with conn.begin():\n        conn.execute(text("DELETE FROM users"))\n`),
    file(`with engine.connect() as conn:\n    with conn.begin():\n        conn.execute(text("DELETE FROM users"))\n`),
  );
});

test("connect() blocks on a project with future=True engines are left as they are", async () => {
  await migrates(
    { "app/run.py": `from sqlalchemy import create_engine, text\n\nengine = create_engine("sqlite://", future=True)\nwith engine.connect() as conn:\n    conn.execute(text("DELETE FROM users"))\n` },
    { "app/run.py": `from sqlalchemy import create_engine, text\n\nengine = create_engine("sqlite://")\nwith engine.connect() as conn:\n    conn.execute(text("DELETE FROM users"))\n` },
  );
});
