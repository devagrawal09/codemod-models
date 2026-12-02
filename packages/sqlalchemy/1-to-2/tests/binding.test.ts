// Bound metadata, reflection, and removed engine and session options.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leftOver, migrates } from "./harness.ts";

test("MetaData(bind=engine) loses the bind, and create_all() in the file takes it", async () => {
  await migrates(
    { "app/db.py": `from sqlalchemy import MetaData, create_engine\n\nengine = create_engine("sqlite://")\nmetadata = MetaData(bind=engine)\nmetadata.create_all()\nmetadata.reflect(only=["users"])\n` },
    { "app/db.py": `from sqlalchemy import MetaData, create_engine\n\nengine = create_engine("sqlite://")\nmetadata = MetaData()\nmetadata.create_all(bind=engine)\nmetadata.reflect(only=["users"], bind=engine)\n` },
  );
});

test("Table(autoload=True) on bound metadata reads from that engine with autoload_with", async () => {
  await migrates(
    { "app/db.py": `from sqlalchemy import MetaData, Table, create_engine\n\nengine = create_engine("sqlite://")\nmetadata = MetaData(engine)\nlogs = Table("logs", metadata, autoload=True)\n` },
    { "app/db.py": `from sqlalchemy import MetaData, Table, create_engine\n\nengine = create_engine("sqlite://")\nmetadata = MetaData()\nlogs = Table("logs", metadata, autoload_with=engine)\n` },
  );
});

test("Table(autoload=True, autoload_with=engine) keeps only autoload_with", async () => {
  await migrates(
    { "app/db.py": `from sqlalchemy import MetaData, Table\n\nmetadata = MetaData()\n\ndef load(engine):\n    return Table("logs", metadata, autoload=True, autoload_with=engine)\n` },
    { "app/db.py": `from sqlalchemy import MetaData, Table\n\nmetadata = MetaData()\n\ndef load(engine):\n    return Table("logs", metadata, autoload_with=engine)\n` },
  );
});

test("Table(autoload=True) with no engine to read from is left for you", async () => {
  const left = await leftOver({ "app/db.py": `from sqlalchemy import MetaData, Table\n\nmetadata = MetaData()\nlogs = Table("logs", metadata, autoload=True)\n` });
  assert.deepEqual(left, ["app/db.py:4:8: `autoload=True` reads from the metadata's engine, which 2.0 doesn't have; write `autoload_with=engine`"]);
});

test("create_engine() loses future=True and the Python 2 options", async () => {
  await migrates(
    { "app/db.py": `from sqlalchemy import create_engine\n\nengine = create_engine("sqlite://", future=True, convert_unicode=True, encoding="utf-8", echo=True)\n` },
    { "app/db.py": `from sqlalchemy import create_engine\n\nengine = create_engine("sqlite://", echo=True)\n` },
  );
});

test("sessionmaker() loses autocommit=False and future=True", async () => {
  await migrates(
    { "app/db.py": `from sqlalchemy.orm import sessionmaker\n\nSessionLocal = sessionmaker(autocommit=False, autoflush=False, future=True)\n` },
    { "app/db.py": `from sqlalchemy.orm import sessionmaker\n\nSessionLocal = sessionmaker(autoflush=False)\n` },
  );
});

test("an autocommit=True session is left for you", async () => {
  const left = await leftOver({ "app/db.py": `from sqlalchemy.orm import Session\n\nsession = Session(autocommit=True)\n` });
  assert.match(left.join("\n"), /^app\/db\.py:3:19: 2\.0 sessions have no autocommit mode/);
});

test("begin(subtransactions=True) is left for you", async () => {
  const left = await leftOver({ "app/db.py": `from sqlalchemy.orm import Session\n\n\ndef work(session: Session):\n    session.begin(subtransactions=True)\n` });
  assert.match(left.join("\n"), /^app\/db\.py:5:5: `begin\(subtransactions=True\)` is gone in 2\.0/);
});
