// Legacy session.query(), executions, loader options, events.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

const BASE = `from sqlalchemy import Column, Integer\nfrom sqlalchemy.orm import declarative_base, Session\nBase = declarative_base()\nclass User(Base):\n    __tablename__ = "users"\n    id = Column(Integer, primary_key=True)\n`;
const file = (body: string) => project({ "app/q.py": BASE + body });

test("session.query() reads its entities, chain and the method that runs it", async () => {
  const out = await inStep(() => sqlalchemy().findQueries(parseFile("app/q.py")).map((q) => [q.entityNodes.map((e) => e.text()), q.chain.map((c) => c.method), q.terminal]), file(
    `def f(session: Session):\n    return session.query(User).filter(User.id > 1).order_by(User.id).all()\n`,
  ));
  assert.deepEqual(out, [[["User"], ["filter", "order_by", "all"], "all"]]);
});

test("a query kept in a variable has no terminal", async () => {
  const out = await inStep(() => sqlalchemy().findQueries(parseFile("app/q.py")).map((q) => q.terminal), file(`def f(db):\n    q = db.query(User).filter_by(id=1)\n    return q\n`));
  assert.deepEqual(out, [null]);
});

test("a query on an unknown receiver counts when it queries a mapped class", async () => {
  const out = await inStep(() => sqlalchemy().findQueries(parseFile("app/q.py")).map((q) => q.sessionNode.text()), file(
    `def f(db, es):\n    db.query(User.id).get(1)\n    es.query("match all")\n`,
  ));
  assert.deepEqual(out, ["db"]);
});

test("executions read the receiver, the statement kind and how parameters are passed", async () => {
  const out = await inStep(() => sqlalchemy().findExecutions(parseFile("app/q.py")).map((e) => [e.method, e.receiver, e.statement, e.params]), file(
    `from sqlalchemy import create_engine, text, select\nengine = create_engine("sqlite://")\nwith engine.connect() as conn:\n    conn.exec_driver_sql("SELECT 1")\n    conn.execute(text("SELECT :x"), {"x": 1})\n    conn.execute(text("INSERT"), [{"x": 1}, {"x": 2}])\ndef f(session: Session):\n    session.scalars(select(User))\n    session.execute(text("x"), params={"a": 1})\n`,
  ));
  assert.deepEqual(out, [
    ["exec_driver_sql", "connection", "string", "none"],
    ["execute", "connection", "text", "dict"],
    ["execute", "connection", "text", "list"],
    ["scalars", "session", "select", "none"],
    ["execute", "session", "text", "dict"],
  ]);
});

test("execute() on something that isn't a connection or session isn't an execution", async () => {
  const out = await inStep(() => sqlalchemy().findExecutions(parseFile("app/q.py")).length, file(`def f(cursor):\n    cursor.execute("SELECT 1")\n`));
  assert.equal(out, 0);
});

test("a statement assigned to a name keeps its kind when executed", async () => {
  const out = await inStep(() => sqlalchemy().findExecutions(parseFile("app/q.py")).map((e) => e.statement), file(
    `from sqlalchemy import text\ndef f(session: Session):\n    sql = text("SELECT 1")\n    session.execute(sql)\n`,
  ));
  assert.deepEqual(out, ["text"]);
});

test("loader options read their attribute paths, chained or not", async () => {
  const out = await inStep(() => sqlalchemy().findLoaderOptions(parseFile("app/q.py")).map((o) => [o.api, o.pathNodes.map((p) => p.text()), nodeText(o.parentNode)]), file(
    `from sqlalchemy.orm import joinedload, selectinload\ndef f(session: Session):\n    session.query(User).options(joinedload(User.addresses), selectinload(User.orders).joinedload(Order.items))\n`,
  ));
  assert.deepEqual(out, [
    ["joinedload", ["User.addresses"], null],
    ["joinedload", ["Order.items"], "selectinload(User.orders)"],
    ["selectinload", ["User.orders"], null],
  ]);
});

test("event.listen and @event.listens_for read their target and event name", async () => {
  const out = await inStep(() => sqlalchemy().findEvents(parseFile("app/q.py")).map((e) => [e.form, nodeText(e.targetNode), e.event]), file(
    `from sqlalchemy import event\nevent.listen(User, "before_insert", stamp)\n@event.listens_for(engine, "connect")\ndef on_connect(dbapi, rec):\n    pass\n`,
  ));
  assert.deepEqual(out, [["listen", "User", "before_insert"], ["listens_for", "engine", "connect"]]);
});
