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

const LEGACY = `from sqlalchemy import Column, Integer, String, DateTime, ForeignKey\nfrom sqlalchemy.orm import DeclarativeBase, relationship\n\nclass Base(DeclarativeBase):\n    pass\n\nclass User(Base):\n    __tablename__ = "users"\n    id = Column(Integer, primary_key=True)\n    email = Column(String(120), nullable=False)\n    created = Column(DateTime)\n    addresses = relationship("Address", back_populates="user")\n\nclass Address(Base):\n    __tablename__ = "addresses"\n    id = Column(Integer, primary_key=True)\n    user_id = Column(Integer, ForeignKey("users.id"))\n    user = relationship("User", back_populates="addresses")\n`;

test("toMappedColumn types each column from its SQLAlchemy type and nullability", async () => {
  const out = await changesOf(() => {
    const m = sqlalchemy();
    const user = m.findModels(parseFile("app/models.py")).find((x) => x.name === "User")!;
    commitChanges(m.columnsOf(user).flatMap((c) => m.toMappedColumn(c)));
  }, project({ "app/models.py": LEGACY }));
  const text = out["app/models.py"]!;
  assert.match(text, /^from typing import Optional$/m);
  assert.match(text, /^import datetime$|^from datetime import datetime$/m);
  assert.match(text, /^from sqlalchemy\.orm import .*Mapped/m);
  assert.match(text, /    id: Mapped\[int\] = mapped_column\(Integer, primary_key=True\)\n/);
  assert.match(text, /    email: Mapped\[str\] = mapped_column\(String\(120\), nullable=False\)\n/);
  assert.match(text, /    created: Mapped\[Optional\[(datetime\.)?datetime\]\] = mapped_column\(DateTime\)\n/);
});

test("toMappedColumn writes T | None when asked", async () => {
  const out = await changesOf(() => {
    const m = sqlalchemy();
    const user = m.findModels(parseFile("app/models.py")).find((x) => x.name === "User")!;
    commitChanges(m.toMappedColumn(m.columnsOf(user).find((c) => c.key === "created")!, { optional: "union" }));
  }, project({ "app/models.py": LEGACY }));
  assert.match(out["app/models.py"]!, /    created: Mapped\[(datetime\.)?datetime \| None\] = mapped_column\(DateTime\)\n/);
});

test("toMappedColumn throws for a type it can't name, unless typeFor names it", async () => {
  const body = LEGACY.replace("email = Column(String(120), nullable=False)", "email = Column(EmailType, nullable=False)");
  const error = await errorOf(() => {
    const m = sqlalchemy();
    const user = m.findModels(parseFile("app/models.py")).find((x) => x.name === "User")!;
    return m.toMappedColumn(m.columnsOf(user).find((c) => c.key === "email")!);
  }, project({ "app/models.py": body }));
  assert.match(error, /`email` has `EmailType`, which maps to no Python type; pass typeFor/);
  const out = await changesOf(() => {
    const m = sqlalchemy();
    const user = m.findModels(parseFile("app/models.py")).find((x) => x.name === "User")!;
    commitChanges(m.toMappedColumn(m.columnsOf(user).find((c) => c.key === "email")!, { typeFor: () => "str" }));
  }, project({ "app/models.py": body }));
  assert.match(out["app/models.py"]!, /email: Mapped\[str\] = mapped_column\(EmailType, nullable=False\)/);
});

test("toMappedRelationship makes one-to-many a list and many-to-one optional", async () => {
  const out = await changesOf(() => {
    const m = sqlalchemy();
    const all = m.findModels(parseFile("app/models.py"));
    const byName = new Map(all.map((x) => [x.name, x]));
    commitChanges(all.flatMap((model) => m.relationshipsOf(model).flatMap((r) => m.toMappedRelationship(model, r, byName))));
  }, project({ "app/models.py": LEGACY }));
  const text = out["app/models.py"]!;
  assert.match(text, /    addresses: Mapped\[List\["Address"\]\] = relationship\("Address", back_populates="user"\)\n/);
  assert.match(text, /    user: Mapped\[Optional\["User"\]\] = relationship\("User", back_populates="addresses"\)\n/);
});

const QUERIES = `from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session, joinedload\n\nclass Base(DeclarativeBase):\n    pass\n\nclass User(Base):\n    __tablename__ = "users"\n    id: Mapped[int] = mapped_column(primary_key=True)\n    name: Mapped[str]\n\n`;
const rewrite = (line: string) => project({ "app/q.py": `${QUERIES}def f(session: Session):\n    return ${line}\n` });
const rewritten = async (line: string) => {
  const out = await changesOf(() => {
    const m = sqlalchemy();
    commitChanges(m.findQueries(parseFile("app/q.py")).flatMap((q) => m.queryToSelect(q)));
  }, rewrite(line));
  return out["app/q.py"]!.split("\n").find((l) => l.startsWith("    return "))!.slice("    return ".length);
};

for (const [before, after] of [
  ["session.query(User).filter(User.id > 1).order_by(User.name).all()", "session.scalars(select(User).where(User.id > 1).order_by(User.name)).all()"],
  ["session.query(User.id, User.name).all()", "session.execute(select(User.id, User.name)).all()"],
  ["session.query(User).filter_by(name='a').first()", "session.scalars(select(User).filter_by(name='a').limit(1)).first()"],
  ["session.query(User).filter(User.id == 1).one()", "session.scalars(select(User).where(User.id == 1)).one()"],
  ["session.query(User.name).filter(User.id == 1).first()", "session.execute(select(User.name).where(User.id == 1).limit(1)).first()"],
  ["session.query(User.name).filter(User.id == 1).scalar()", "session.execute(select(User.name).where(User.id == 1)).scalar_one_or_none()"],
  ["session.query(User).filter(User.id > 1).count()", "session.scalar(select(func.count()).select_from(select(User).where(User.id > 1).subquery()))"],
  ["session.query(User).get(5)", "session.get(User, 5)"],
  // ensureImport takes `.delete()` and `.update()` as uses of the names, so it imports them under an alias (GAPS.md).
  ["session.query(User).filter(User.id > 1).delete()", "session.execute(delete2(User).where(User.id > 1)).rowcount"],
  ["session.query(User).filter(User.id == 1).update({'name': 'b'}, synchronize_session=False)", "session.execute(update2(User).where(User.id == 1).values({'name': 'b'}).execution_options(synchronize_session=False)).rowcount"],
  ["session.query(User).options(joinedload(User.addresses)).all()", "session.scalars(select(User).options(joinedload(User.addresses))).unique().all()"],
  ["session.query(User).join(User.addresses).filter(Address.id > 1).all()", "session.scalars(select(User).join(User.addresses).where(Address.id > 1)).unique().all()"],
  ["session.query(User.id).join(User.addresses).all()", "session.execute(select(User.id).join(User.addresses)).all()"],
  ["session.query(User).yield_per(100).all()", "session.scalars(select(User).execution_options(yield_per=100)).all()"],
] as const) {
  test(`queryToSelect: ${before}`, async () => {
    assert.equal(await rewritten(before), after);
  });
}

test("queryToSelect imports what it writes", async () => {
  const out = await changesOf(() => {
    const m = sqlalchemy();
    commitChanges(m.findQueries(parseFile("app/q.py")).flatMap((q) => m.queryToSelect(q)));
  }, rewrite("session.query(User).count()"));
  assert.match(out["app/q.py"]!, /^from sqlalchemy import (func, select|select, func)$/m);
});

test("queryToSelect on two queries in one file imports select once", async () => {
  const out = await changesOf(() => {
    const m = sqlalchemy();
    commitChanges(m.findQueries(parseFile("app/q.py")).flatMap((q) => m.queryToSelect(q)));
  }, project({ "app/q.py": `${QUERIES}def f(session: Session):\n    a = session.query(User).all()\n    b = session.query(User).first()\n    return a, b\n` }));
  const text = out["app/q.py"]!;
  assert.match(text, /a = session\.scalars\(select\(User\)\)\.all\(\)/);
  assert.match(text, /b = session\.scalars\(select\(User\)\.limit\(1\)\)\.first\(\)/);
  assert.equal(text.match(/import select|, select/g)?.length, 1);
});

test("queryToSelect throws for a query that is kept, naming the place", async () => {
  const error = await errorOf(() => {
    const m = sqlalchemy();
    return m.findQueries(parseFile("app/q.py")).flatMap((q) => m.queryToSelect(q));
  }, rewrite("session.query(User).filter(User.id > 1)"));
  assert.match(error, /app\/q\.py:\d+:\d+: the query is kept or iterated, not run here/);
});

test("queryToSelect throws for a method select() has no form of", async () => {
  const error = await errorOf(() => {
    const m = sqlalchemy();
    return m.findQueries(parseFile("app/q.py")).flatMap((q) => m.queryToSelect(q));
  }, rewrite("session.query(User).with_parent(u).all()"));
  assert.match(error, /`\.with_parent\(\)` has no select\(\) form/);
});

test("queryToSelect throws for one entity that may be a class or a column", async () => {
  const error = await errorOf(() => {
    const m = sqlalchemy();
    return m.findQueries(parseFile("app/q.py")).flatMap((q) => m.queryToSelect(q));
  }, project({ "app/q.py": `${QUERIES}def f(session: Session, cls):\n    return session.query(cls).filter_by(id=1).one_or_none()\n` }));
  assert.match(error, /app\/q\.py:\d+:\d+: can't tell whether `cls` is a mapped class or a column/);
});
