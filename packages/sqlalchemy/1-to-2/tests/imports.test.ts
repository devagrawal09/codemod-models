// Names that moved to sqlalchemy.orm or were removed.
import { test } from "node:test";
import { migrates } from "./harness.ts";

test("declarative_base moves from sqlalchemy.ext.declarative to sqlalchemy.orm", async () => {
  await migrates(
    { "app/base.py": `from sqlalchemy.ext.declarative import declarative_base, declared_attr\n\nBase = declarative_base()\n` },
    { "app/base.py": `from sqlalchemy.orm import declarative_base, declared_attr\n\nBase = declarative_base()\n` },
  );
});

test("an import naming what stays in sqlalchemy.ext.declarative is split in two", async () => {
  await migrates(
    { "app/base.py": `from sqlalchemy.ext.declarative import as_declarative, DeferredReflection\n` },
    { "app/base.py": `from sqlalchemy.orm import as_declarative\nfrom sqlalchemy.ext.declarative import DeferredReflection\n` },
  );
});

test("relation() becomes relationship(), in the import and at each use", async () => {
  await migrates(
    { "app/tags.py": `from sqlalchemy.orm import relation\nfrom app.models import Base\n\nclass Tag(Base):\n    __tablename__ = "tags"\n    users = relation("User")\n` },
    { "app/tags.py": `from sqlalchemy.orm import relationship\nfrom app.models import Base\n\nclass Tag(Base):\n    __tablename__ = "tags"\n    users = relationship("User")\n` },
  );
});

test("relation() through a module alias becomes relationship()", async () => {
  await migrates(
    { "app/tags.py": `from sqlalchemy import orm\nfrom app.models import Base\n\nclass Tag(Base):\n    __tablename__ = "tags"\n    users = orm.relation("User")\n` },
    { "app/tags.py": `from sqlalchemy import orm\nfrom app.models import Base\n\nclass Tag(Base):\n    __tablename__ = "tags"\n    users = orm.relationship("User")\n` },
  );
});

test("a file importing relation and relationship keeps one relationship", async () => {
  await migrates(
    { "app/tags.py": `from sqlalchemy.orm import relation, relationship\n\nx = relation("User")\ny = relationship("User")\n` },
    { "app/tags.py": `from sqlalchemy.orm import relationship\n\nx = relationship("User")\ny = relationship("User")\n` },
  );
});

test("ImmutableProperties becomes ReadOnlyProperties, in the import and at each use", async () => {
  await migrates(
    { "app/auto_init.py": `from sqlalchemy.util._collections import ImmutableProperties\n\n\ndef relationships(mapper) -> ImmutableProperties:\n    rels: ImmutableProperties = mapper.relationships\n    return rels\n` },
    { "app/auto_init.py": `from sqlalchemy.util._collections import ReadOnlyProperties\n\n\ndef relationships(mapper) -> ReadOnlyProperties:\n    rels: ReadOnlyProperties = mapper.relationships\n    return rels\n` },
  );
});

test("LegacyRow and LegacyCursorResult become Row and CursorResult", async () => {
  await migrates(
    { "app/rows.py": `from sqlalchemy.engine import LegacyCursorResult, LegacyRow\n\n\ndef first(result: LegacyCursorResult) -> LegacyRow:\n    return result.first()\n` },
    { "app/rows.py": `from sqlalchemy.engine import CursorResult, Row\n\n\ndef first(result: CursorResult) -> Row:\n    return result.first()\n` },
  );
});
