// Declarative classes: bases, mapped classes, columns, relationships.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

const BASE = `from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship\nclass Base(DeclarativeBase):\n    pass\n`;
const models = (body: string) => project({ "app/models.py": BASE + body });
const columns = () => {
  const m = sqlalchemy();
  return m.columnsOf(m.findModels(parseFile("app/models.py")).at(-1)!).map((c) => [c.key, c.api, nodeText(c.mappedTypeNode), c.optional, c.typeName, c.primaryKey, c.foreignKey]);
};

test("a DeclarativeBase subclass is a base, and its subclasses are mapped", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/models.py")).map((m) => [m.name, m.kind, m.tableName]), models(
    `class User(Base):\n    __tablename__ = "users"\n    id: Mapped[int] = mapped_column(primary_key=True)\n`,
  ));
  assert.deepEqual(out, [["Base", "base", null], ["User", "mapped", "users"]]);
});

test("a base imported from another file maps the classes that inherit it", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/user.py")).map((m) => [m.name, m.kind]), project({
    "app/__init__.py": "",
    "app/base.py": BASE,
    "app/user.py": `from sqlalchemy.orm import Mapped, mapped_column\nfrom app.base import Base\nclass User(Base):\n    __tablename__ = "users"\n    id: Mapped[int] = mapped_column(primary_key=True)\n`,
  }));
  assert.deepEqual(out, [["User", "mapped"]]);
});

test("declarative_base() still makes a base", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/models.py")).map((m) => [m.name, m.kind]), project({
    "app/models.py": `from sqlalchemy.orm import declarative_base\nfrom sqlalchemy import Column, Integer\nBase = declarative_base()\nclass User(Base):\n    __tablename__ = "users"\n    id = Column(Integer, primary_key=True)\n`,
  }));
  assert.deepEqual(out, [["User", "mapped"]]);
});

test("a subclass with __abstract__ = True is abstract", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/models.py")).map((m) => [m.name, m.kind]), models(`class Timestamped(Base):\n    __abstract__ = True\n`));
  assert.deepEqual(out, [["Base", "base"], ["Timestamped", "abstract"]]);
});

test("a plain class with Mapped annotations is a mixin", async () => {
  const out = await inStep(() => sqlalchemy().findModels(parseFile("app/models.py")).map((m) => [m.name, m.kind]), models(`class HasId:\n    id: Mapped[int] = mapped_column(primary_key=True)\n`));
  assert.deepEqual(out, [["Base", "base"], ["HasId", "mixin"]]);
});

test("mapped_column reads its Mapped type, optionality and arguments", async () => {
  const out = await inStep(columns, models(
    `from typing import Optional\nfrom sqlalchemy import String, ForeignKey\nclass Address(Base):\n    __tablename__ = "addresses"\n    id: Mapped[int] = mapped_column(primary_key=True)\n    email: Mapped[Optional[str]] = mapped_column(String(120))\n    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))\n`,
  ));
  assert.deepEqual(out, [
    ["id", "mapped_column", "int", false, null, true, null],
    ["email", "mapped_column", "str", true, "String", false, null],
    ["user_id", "mapped_column", "int", true, null, false, "users.id"],
  ]);
});

test("a Mapped annotation alone is a column", async () => {
  const out = await inStep(columns, models(`class User(Base):\n    __tablename__ = "users"\n    name: Mapped[str]\n`));
  assert.deepEqual(out, [["name", null, "str", false, null, false, null]]);
});

test("an untyped Column is a column with no Mapped type", async () => {
  const out = await inStep(columns, models(`from sqlalchemy import Column, Integer\nclass User(Base):\n    __tablename__ = "users"\n    id = Column(Integer, primary_key=True)\n`));
  assert.deepEqual(out, [["id", "Column", null, false, "Integer", true, null]]);
});

test("a relationship takes its target and collection from Mapped", async () => {
  const out = await inStep(() => {
    const m = sqlalchemy();
    return m.relationshipsOf(m.findModels(parseFile("app/models.py")).at(-1)!).map((r) => [r.key, r.target, r.mapped, r.collection, r.backPopulates]);
  }, models(
    `from typing import List\nfrom sqlalchemy.orm import WriteOnlyMapped\nclass User(Base):\n    __tablename__ = "users"\n    addresses: Mapped[List["Address"]] = relationship(back_populates="user")\n    profile: Mapped["Profile"] = relationship()\n    events: WriteOnlyMapped["Event"] = relationship()\n    tags = relationship("Tag", lazy="selectin")\n`,
  ));
  assert.deepEqual(out, [
    ["addresses", "Address", "Mapped", "list", "user"],
    ["profile", "Profile", "Mapped", null, null],
    ["events", "Event", "WriteOnlyMapped", null, null],
    ["tags", "Tag", null, null, null],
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
    "app/user.py": `from sqlalchemy.orm import Mapped, mapped_column, relationship\nfrom app.base import Base\nfrom app.address import Address\nclass User(Base):\n    __tablename__ = "users"\n    id: Mapped[int] = mapped_column(primary_key=True)\n    addresses = relationship(Address)\n`,
    "app/address.py": `from sqlalchemy.orm import Mapped, mapped_column\nfrom app.base import Base\nclass Address(Base):\n    __tablename__ = "addresses"\n    id: Mapped[int] = mapped_column(primary_key=True)\n`,
  }));
  assert.equal(out, "Address");
});
