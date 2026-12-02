// ORM: string paths, Query.get, rows by name, removed Query methods.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leftOver, migrates } from "./harness.ts";

const file = (body: string, imports = "joinedload") => ({ "app/q.py": `from sqlalchemy.orm import Session, ${imports}\nfrom app.models import User\n\n\ndef run(session: Session):\n${body}` });

test("a loader option's string path becomes the class's attribute", async () => {
  await migrates(file(`    return session.query(User).options(joinedload("addresses")).all()\n`), file(`    return session.query(User).options(joinedload(User.addresses)).all()\n`));
});

test("a dotted loader path loads the steps before the last by default, as 1.x read it", async () => {
  await migrates(
    file(`    return session.query(User).options(joinedload("addresses.user")).all()\n`),
    { "app/q.py": `from sqlalchemy.orm import Session, joinedload\nfrom app.models import User\nfrom app.models import Address\nfrom sqlalchemy.orm import defaultload\n\n\ndef run(session: Session):\n    return session.query(User).options(defaultload(User.addresses).joinedload(Address.user)).all()\n` },
  );
});

test("joinedload_all() becomes a chain of joinedload()", async () => {
  await migrates(
    { "app/q.py": `from sqlalchemy.orm import joinedload_all\nfrom app.models import User, Address\n\nopt = joinedload_all(User.addresses, Address.user)\n` },
    { "app/q.py": `from sqlalchemy.orm import joinedload\nfrom app.models import User, Address\n\nopt = joinedload(User.addresses).joinedload(Address.user)\n` },
  );
});

test("joinedload_all() in a file that imports joinedload drops its import", async () => {
  await migrates(
    { "app/q.py": `from sqlalchemy.orm import joinedload, joinedload_all\nfrom app.models import User\n\nopts = [joinedload(User.addresses), joinedload_all(User.addresses)]\n` },
    { "app/q.py": `from sqlalchemy.orm import joinedload\nfrom app.models import User\n\nopts = [joinedload(User.addresses), joinedload(User.addresses)]\n` },
  );
});

test("a string loader path whose class isn't clear is left for you", async () => {
  const left = await leftOver({ "app/q.py": `from sqlalchemy.orm import joinedload\n\nOPTIONS = [joinedload("addresses")]\n` });
  assert.match(left.join("\n"), /^app\/q\.py:3:12: `joinedload\("addresses"\)` names attributes by string/);
});

test("query.join() by string joins by the relationship", async () => {
  await migrates(file(`    return session.query(User).join("addresses").all()\n`, "Session"), file(`    return session.query(User).join(User.addresses).all()\n`, "Session"));
});

test("query(User).get(id) becomes session.get(User, id)", async () => {
  await migrates(file(`    return session.query(User).get(5)\n`, "Session"), file(`    return session.get(User, 5)\n`, "Session"));
});

test("query(User).options(...).get(id) passes the options to session.get()", async () => {
  await migrates(
    file(`    return session.query(User).options(joinedload(User.addresses)).get(5)\n`),
    file(`    return session.get(User, 5, options=[joinedload(User.addresses)])\n`),
  );
});

test("a row read by name is read through ._mapping", async () => {
  await migrates(
    file(`    for row in session.execute(text("SELECT id, name FROM users")):\n        print(row["name"], row[0], row.keys(), dict(row), "id" in row)\n`, "Session"),
    file(`    for row in session.execute(text("SELECT id, name FROM users")):\n        print(row._mapping["name"], row[0], row._mapping.keys(), dict(row._mapping), "id" in row._mapping)\n`, "Session"),
  );
});

test("Query.from_self() is left for you", async () => {
  const left = await leftOver(file(`    return session.query(User).from_self().all()\n`, "Session"));
  assert.match(left.join("\n"), /^app\/q\.py:6:12: `Query\.from_self\(\)` is removed in 2\.0/);
});

test("an annotated relationship gets its annotation wrapped in Mapped[]", async () => {
  await migrates(
    { "app/tags.py": `from sqlalchemy import Column, Integer, orm\nfrom app.models import Base\n\n\nclass Tag(Base):\n    __tablename__ = "tags"\n    id = Column(Integer, primary_key=True)\n    users: list["User"] = orm.relationship("User")\n    name: str = Column(Integer)\n` },
    { "app/tags.py": `from sqlalchemy import Column, Integer, orm\nfrom app.models import Base\n\n\nclass Tag(Base):\n    __tablename__ = "tags"\n    id = Column(Integer, primary_key=True)\n    users: orm.Mapped[list["User"]] = orm.relationship("User")\n    name: str = Column(Integer)\n` },
  );
});

test("a mapped class with an annotation and no value allows unmapped annotations", async () => {
  await migrates(
    { "app/tags.py": `from sqlalchemy import Column, Integer\nfrom app.models import Base\n\n\nclass Tag(Base):\n    __tablename__ = "tags"\n    id = Column(Integer, primary_key=True)\n    score: int\n` },
    { "app/tags.py": `from sqlalchemy import Column, Integer\nfrom app.models import Base\n\n\nclass Tag(Base):\n    __allow_unmapped__ = True\n    __tablename__ = "tags"\n    id = Column(Integer, primary_key=True)\n    score: int\n` },
  );
});
