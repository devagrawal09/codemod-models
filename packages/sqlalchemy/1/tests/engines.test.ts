// Engines, session factories, and what an expression holds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

const file = (body: string) => project({ "app/db.py": body });

test("create_engine reads its URL, options and whether it is 2.0-style", async () => {
  const out = await inStep(() => sqlalchemy().findEngines(parseFile("app/db.py")).map((e) => [e.api, nodeText(e.nameNode), nodeText(e.urlNode), [...e.options.keys()], e.future]), file(
    `from sqlalchemy import create_engine\nfrom sqlalchemy.ext.asyncio import create_async_engine\na = create_engine("sqlite://", echo=True)\nb = create_engine(URL, future=True)\nc = create_async_engine(URL)\n`,
  ));
  assert.deepEqual(out, [
    ["create_engine", "a", '"sqlite://"', ["echo"], false],
    ["create_engine", "b", "URL", ["future"], true],
    ["create_async_engine", "c", "URL", [], true],
  ]);
});

test("sqlalchemy.future's create_engine is 2.0-style", async () => {
  const out = await inStep(() => sqlalchemy().findEngines(parseFile("app/db.py")).map((e) => [e.module, e.future]), file(
    `from sqlalchemy.future import create_engine\ne = create_engine("sqlite://")\n`,
  ));
  assert.deepEqual(out, [["sqlalchemy.future", true]]);
});

test("sessionmaker and scoped_session read bind, autocommit and the inner factory", async () => {
  const out = await inStep(() => sqlalchemy().findSessionFactories(parseFile("app/db.py")).map((f) => [f.api, nodeText(f.nameNode), nodeText(f.bindNode), f.autocommit, nodeText(f.innerNode)]), file(
    `from sqlalchemy.orm import sessionmaker, scoped_session\nSessionLocal = sessionmaker(bind=engine, autocommit=False)\ndb = scoped_session(sessionmaker(engine))\n`,
  ));
  assert.deepEqual(out, [
    ["sessionmaker", "SessionLocal", "engine", false, null],
    ["scoped_session", "db", null, null, "sessionmaker(engine)"],
    ["sessionmaker", null, null, null, null],
  ]);
});

test("holdsOf follows names through factories, connections, queries and results", async () => {
  const out = await inStep(() => {
    const m = sqlalchemy();
    const root = parseFile("app/db.py");
    return ["engine", "conn", "SessionLocal", "session", "q", "result", "row"].map((name) => {
      const id = root.findAll({ rule: { kind: "identifier", regex: `^${name}$` } }).at(-1)!;
      return [name, m.holdsOf(id)];
    });
  }, file(
    `from sqlalchemy import create_engine\nfrom sqlalchemy.orm import sessionmaker\nengine = create_engine("sqlite://")\nSessionLocal = sessionmaker(bind=engine)\nsession = SessionLocal()\nq = session.query(User).filter(User.id == 1)\nwith engine.connect() as conn:\n    result = conn.execute(stmt)\n    row = result.first()\nprint(engine, conn, SessionLocal, session, q, result, row)\n`,
  ));
  assert.deepEqual(out, [
    ["engine", "engine"], ["conn", "connection"], ["SessionLocal", "sessionFactory"], ["session", "session"], ["q", "query"], ["result", "result"], ["row", "row"],
  ]);
});

test("a parameter annotated Session holds a session", async () => {
  const out = await inStep(() => {
    const root = parseFile("app/db.py");
    return sqlalchemy().holdsOf(root.findAll({ rule: { kind: "identifier", regex: "^db$" } }).at(-1)!);
  }, file(`from typing import Optional\nfrom sqlalchemy.orm import Session\ndef get(db: Optional[Session] = None):\n    return db\n`));
  assert.equal(out, "session");
});

test("self.session holds what the class assigns to it", async () => {
  const out = await inStep(() => {
    const root = parseFile("app/db.py");
    return sqlalchemy().holdsOf(root.findAll({ rule: { kind: "attribute", regex: "^self\\.session$" } }).at(-1)!);
  }, file(`from sqlalchemy.orm import Session\nclass Repo:\n    def __init__(self, session: Session):\n        self.session: Session = session\n    def all(self):\n        return self.session\n`));
  assert.equal(out, "session");
});

test("calling a session factory the class keeps gives a session", async () => {
  const out = await inStep(() => {
    const root = parseFile("app/db.py");
    return sqlalchemy().holdsOf(root.findAll({ rule: { kind: "identifier", regex: "^session$" } }).at(-1)!);
  }, file(`from sqlalchemy.orm import sessionmaker\nclass Store:\n    def __init__(self, engine):\n        self.session_maker = sessionmaker(bind=engine)\n    def clear(self):\n        with self.session_maker() as session:\n            return session\n`));
  assert.equal(out, "session");
});

test("iterating a result, or its fetchall(), in a comprehension gives rows", async () => {
  const out = await inStep(() => {
    const root = parseFile("app/db.py");
    return root.findAll({ rule: { kind: "call", regex: "^dict\\(" } }).map((call) => sqlalchemy().holdsOf(call.field("arguments")!.child(1)!));
  }, file(`from sqlalchemy import create_engine\nengine = create_engine("sqlite://")\nwith engine.connect() as conn:\n    a = [dict(row) for row in conn.execute(q)]\n    b = [dict(r) for r in conn.execute(q).fetchall()]\n`));
  assert.deepEqual(out, ["row", "row"]);
});
