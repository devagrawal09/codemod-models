// Which projects it reads, the requirement bump, and the typed and select options.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leftOver, migrate, migrates, pyproject } from "./harness.ts";

const PING = `from sqlalchemy.orm import Session\nfrom sqlalchemy import text\n\n\ndef ping(session: Session):\n    session.execute("SELECT 1")\n`;

test("a project already on SQLAlchemy 2 is left as it is", async () => {
  await migrates({ "pyproject.toml": pyproject(">=2.0"), "app/ping.py": PING }, { "app/ping.py": PING, "pyproject.toml": pyproject(">=2.0") });
});

test("a PEP 621 requirement on 1.x moves to >=2.0,<3", async () => {
  await migrates({}, { "pyproject.toml": pyproject(">=2.0,<3") });
});

test("a Poetry requirement on 1.x moves to ^2.0, extras kept", async () => {
  await migrates(
    { "pyproject.toml": `[tool.poetry.dependencies]\npython = "^3.10"\nSQLAlchemy = {version = "^1.4.29", extras = ["asyncio"]}\nalembic = "^1.7"\n` },
    { "pyproject.toml": `[tool.poetry.dependencies]\npython = "^3.10"\nSQLAlchemy = {version = "^2.0", extras = ["asyncio"]}\nalembic = "^1.7"\n` },
  );
});

test("a pinned requirements line moves to >=2.0,<3", async () => {
  await migrates(
    { "pyproject.toml": null, "requirements.txt": `flask==2.2.0\nSQLAlchemy==1.4.46\n` },
    { "requirements.txt": `flask==2.2.0\nSQLAlchemy>=2.0,<3\n` },
  );
});

test("the requirement can name another 2.x version", async () => {
  await migrates({}, { "pyproject.toml": pyproject(">=2.0.36,<3") }, { sqlalchemyVersion: "2.0.36" });
});

test("a bumped manifest with a lockfile and companion packages says what to check", async () => {
  const left = await leftOver({
    "pyproject.toml": `[tool.poetry.dependencies]\nSQLAlchemy = "^1.4"\nFlask-SQLAlchemy = "^2.5"\n`,
    "poetry.lock": `[[package]]\nname = "sqlalchemy"\nversion = "1.4.46"\n`,
  });
  assert.deepEqual(left, [
    "pyproject.toml: Flask-SQLAlchemy 3.0.4 or later supports SQLAlchemy 2; check the version declared here",
    "poetry.lock: still locks SQLAlchemy 1.x; update it (poetry lock, uv lock...)",
  ]);
});

test("typed: true with types names the Python type of a custom column type", async () => {
  const run = await migrate(
    { "app/tags.py": `from sqlalchemy import Column\nfrom app.guid import GUID\nfrom app.models import Base\n\n\nclass Tag(Base):\n    __tablename__ = "tags"\n    id = Column(GUID, primary_key=True)\n` },
    { typed: true, types: { GUID: "uuid:UUID" } },
  );
  assert.match(run.files["app/tags.py"]!, /^from uuid import UUID$/m);
  assert.match(run.files["app/tags.py"]!, /^    id: Mapped\[UUID\] = mapped_column\(GUID, primary_key=True\)$/m);
});

test("typed: true types the mapped classes with Mapped and mapped_column", async () => {
  const run = await migrate({}, { typed: true });
  const [imports, body] = run.files["app/models.py"]!.split("\n\nBase = declarative_base()\n");
  // New imports come in a different order between runs (GAPS.md), so they are compared as sets.
  const set = (lines: string[]) => lines.map((l) => l.replace(/import (.*)$/, (_, names: string) => `import ${names.split(", ").sort().join(", ")}`)).sort();
  assert.deepEqual(set(imports!.split("\n")), set([
    "from sqlalchemy import Column, ForeignKey, Integer, String",
    "from sqlalchemy.orm import declarative_base, relationship",
    "from typing import List, Optional",
    "from sqlalchemy.orm import Mapped, mapped_column",
  ]));
  assert.equal(
    body,
    `

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(50), nullable=False)
    addresses: Mapped[List["Address"]] = relationship("Address", back_populates="user")


class Address(Base):
    __tablename__ = "addresses"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[Optional[str]] = mapped_column(String(120))
    user_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"))
    user: Mapped[Optional["User"]] = relationship("User", back_populates="addresses")
`,
  );
});

test("select: true runs queries as select()", async () => {
  await migrates(
    { "app/q.py": `from sqlalchemy.orm import Session\nfrom app.models import User\n\n\ndef named(session: Session, name):\n    return session.query(User).filter(User.name == name).all()\n` },
    { "app/q.py": `from sqlalchemy.orm import Session\nfrom app.models import User\nfrom sqlalchemy import select\n\n\ndef named(session: Session, name):\n    return session.scalars(select(User).where(User.name == name)).all()\n` },
    { select: true },
  );
});
