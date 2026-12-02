// Engines, session factories, and what an expression holds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

const file = (body: string) => project({ "app/db.py": body });

test("create_engine reads its URL and options, and create_async_engine is async", async () => {
  const out = await inStep(() => sqlalchemy().findEngines(parseFile("app/db.py")).map((e) => [e.api, nodeText(e.nameNode), nodeText(e.urlNode), [...e.options.keys()], e.async]), file(
    `from sqlalchemy import create_engine\nfrom sqlalchemy.ext.asyncio import create_async_engine\na = create_engine("sqlite://", echo=True)\nc = create_async_engine(URL)\n`,
  ));
  assert.deepEqual(out, [
    ["create_engine", "a", '"sqlite://"', ["echo"], false],
    ["create_async_engine", "c", "URL", [], true],
  ]);
});

test("sessionmaker, async_sessionmaker and scoped_session read bind, expire_on_commit and the inner factory", async () => {
  const out = await inStep(() => sqlalchemy().findSessionFactories(parseFile("app/db.py")).map((f) => [f.api, nodeText(f.nameNode), nodeText(f.bindNode), f.expireOnCommit, nodeText(f.innerNode)]), file(
    `from sqlalchemy.orm import sessionmaker, scoped_session\nfrom sqlalchemy.ext.asyncio import async_sessionmaker\nSessionLocal = sessionmaker(bind=engine)\nAsyncLocal = async_sessionmaker(engine, expire_on_commit=False)\ndb = scoped_session(sessionmaker(engine))\n`,
  ));
  assert.deepEqual(out, [
    ["sessionmaker", "SessionLocal", "engine", null, null],
    ["async_sessionmaker", "AsyncLocal", null, false, null],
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
