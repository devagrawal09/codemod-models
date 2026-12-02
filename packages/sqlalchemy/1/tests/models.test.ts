// Declarative classes: bases, mapped classes, columns, relationships.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

const BASE = `from sqlalchemy.orm import declarative_base\nBase = declarative_base()\n`;
const models = (body: string) => project({ "app/models.py": BASE + body });

test("a subclass of declarative_base() is a mapped class with its table name", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/models.py")).map((m) => [m.name, m.kind, m.tableName]), models(
    `from sqlalchemy import Column, Integer\nclass User(Base):\n    __tablename__ = "users"\n    id = Column(Integer, primary_key=True)\n`,
  ));
  assert.deepEqual(out, [["User", "mapped", "users"]]);
});

test("a base imported from another file maps the classes that inherit it", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/user.py")).map((m) => [m.name, m.kind]), project({
    "app/__init__.py": "",
    "app/base.py": BASE,
    "app/user.py": `from sqlalchemy import Column, Integer\nfrom app.base import Base\nclass User(Base):\n    __tablename__ = "users"\n    id = Column(Integer, primary_key=True)\n`,
  }));
  assert.deepEqual(out, [["User", "mapped"]]);
});

test("a subclass with __abstract__ = True is abstract", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/models.py")).map((m) => [m.name, m.kind]), models(
    `class Timestamped(Base):\n    __abstract__ = True\n`,
  ));
  assert.deepEqual(out, [["Timestamped", "abstract"]]);
});

test("a plain class that declares columns is a mixin", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/models.py")).map((m) => [m.name, m.kind]), models(
    `import sqlalchemy as sa\nclass HasId:\n    id = sa.Column(sa.Integer, primary_key=True)\n`,
  ));
  assert.deepEqual(out, [["HasId", "mixin"]]);
});

test("an @as_declarative class is a base, and its subclasses are mapped", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/models.py")).map((m) => [m.name, m.kind]), project({
    "app/models.py": `from sqlalchemy.orm import as_declarative\nfrom sqlalchemy import Column, Integer\n@as_declarative()\nclass Base:\n    id = Column(Integer, primary_key=True)\nclass User(Base):\n    __tablename__ = "users"\n`,
  }));
  assert.deepEqual(out, [["Base", "base"], ["User", "mapped"]]);
});

test("a class mapped with @registry.mapped is mapped", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/models.py")).map((m) => [m.name, m.kind, m.registryMapped]), project({
    "app/models.py": `from sqlalchemy.orm import registry\nfrom sqlalchemy import Column, Integer\nreg = registry()\n@reg.mapped\nclass User:\n    __tablename__ = "users"\n    id = Column(Integer, primary_key=True)\n`,
  }));
  assert.deepEqual(out, [["User", "mapped", true]]);
});

test("a class that doesn't use SQLAlchemy isn't a model", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/models.py")).length, models(`class Plain:\n    x = 1\n`));
  assert.equal(out, 0);
});

test("a column reads its key, type, constraints and foreign key", async () => {
  const out = await inStep(() => {
    const m = sqlalchemy();
    return m.columnsOf(m.findModels(parseFile("app/models.py"))[0]).map((c) => [c.key, c.typeName, c.primaryKey, c.nullable, c.unique, c.index, c.foreignKey]);
  }, models(
    `from sqlalchemy import Column, Integer, String, ForeignKey\nclass Address(Base):\n    __tablename__ = "addresses"\n    id = Column(Integer, primary_key=True)\n    email = Column(String(120), nullable=False, unique=True, index=True)\n    user_id = Column(Integer, ForeignKey("users.id"))\n`,
  ));
  assert.deepEqual(out, [
    ["id", "Integer", true, null, false, false, null],
    ["email", "String", false, false, true, true, null],
    ["user_id", "Integer", false, null, false, false, "users.id"],
  ]);
});

test("a column with its own database name reads it", async () => {
  const out = await inStep(() => {
    const m = sqlalchemy();
    return m.columnsOf(m.findModels(parseFile("app/models.py"))[0]).map((c) => [c.key, c.dbName]);
  }, models(`from sqlalchemy import Column, String\nclass User(Base):\n    __tablename__ = "users"\n    name = Column("user_name", String)\n`));
  assert.deepEqual(out, [["name", "user_name"]]);
});

test("deferred(), column_property() and @declared_attr columns name their wrapper", async () => {
  const out = await inStep(() => {
    const m = sqlalchemy();
    return m.columnsOf(m.findModels(parseFile("app/models.py"))[0]).map((c) => [c.key, c.wrapper]);
  }, models(
    `from sqlalchemy import Column, Integer, Text\nfrom sqlalchemy.orm import deferred, column_property, declared_attr\nclass Doc(Base):\n    __tablename__ = "docs"\n    body = deferred(Column(Text))\n    size = column_property(Column(Integer))\n    @declared_attr\n    def owner_id(cls):\n        return Column(Integer)\n`,
  ));
  assert.deepEqual(out, [["body", "deferred"], ["size", "column_property"], ["owner_id", "declared_attr"]]);
});

test("an annotated column keeps its annotation", async () => {
  const out = await inStep(() => {
    const m = sqlalchemy();
    return m.columnsOf(m.findModels(parseFile("app/models.py"))[0]).map((c) => nodeText(c.annotationNode));
  }, models(`from sqlalchemy import Column, Integer\nclass User(Base):\n    __tablename__ = "users"\n    id: int = Column(Integer, primary_key=True)\n`));
  assert.deepEqual(out, ["int"]);
});

test("a relationship reads its target, back_populates, backref and loading options", async () => {
  const out = await inStep(() => {
    const m = sqlalchemy();
    return m.relationshipsOf(m.findModels(parseFile("app/models.py"))[0]).map((r) => [r.key, r.target, r.backPopulates, r.backref, r.lazy, r.uselist, r.cascade]);
  }, models(
    `from sqlalchemy.orm import relationship, backref\nclass User(Base):\n    __tablename__ = "users"\n    addresses = relationship("Address", back_populates="user", lazy="dynamic", cascade="all, delete-orphan")\n    profile = relationship(Profile, uselist=False, backref=backref("user"))\n`,
  ));
  assert.deepEqual(out, [
    ["addresses", "Address", "user", null, "dynamic", null, "all, delete-orphan"],
    ["profile", "Profile", null, "user", null, false, null],
  ]);
});

test("targetOf finds the class a relationship names, in another file", async () => {
  const out = await inStep(() => {
    const m = sqlalchemy();
    const user = m.findModels(parseFile("app/user.py"))[0];
    return m.targetOf(m.relationshipsOf(user)[0])?.name ?? null;
  }, project({
    "app/__init__.py": "",
    "app/base.py": BASE,
    "app/user.py": `from sqlalchemy import Column, Integer\nfrom sqlalchemy.orm import relationship\nfrom app.base import Base\nfrom app.address import Address\nclass User(Base):\n    __tablename__ = "users"\n    id = Column(Integer, primary_key=True)\n    addresses = relationship(Address)\n`,
    "app/address.py": `from sqlalchemy import Column, Integer\nfrom app.base import Base\nclass Address(Base):\n    __tablename__ = "addresses"\n    id = Column(Integer, primary_key=True)\n`,
  }));
  assert.equal(out, "Address");
});
