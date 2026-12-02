// Core statements: list and keyword forms become positional arguments and methods.
import { test } from "node:test";
import { migrates } from "./harness.ts";

const file = (body: string) => ({ "app/q.py": `from sqlalchemy import select, insert, update, delete, case, table, column\nfrom app.models import User\n\n${body}` });
// ensureImport adds a statement after the others; it doesn't merge into an existing import (GAPS.md).
const after = (body: string, added = "") => ({ "app/q.py": `from sqlalchemy import select, insert, update, delete, case, table, column\nfrom app.models import User\n${added ? `from sqlalchemy import ${added}\n` : ""}\n${body}` });

test("select([a, b]) takes its columns as positional arguments", async () => {
  await migrates(file(`q = select([User.id, User.name])\n`), after(`q = select(User.id, User.name)\n`));
});

test("select()'s positional whereclause becomes .where()", async () => {
  await migrates(file(`q = select([User.id], User.id > 5)\n`), after(`q = select(User.id).where(User.id > 5)\n`));
});

test("select()'s keywords become the methods they name, lists spread", async () => {
  await migrates(
    file(`q = select([User.id], order_by=[User.name, User.id], limit=10, distinct=True)\n`),
    after(`q = select(User.id).order_by(User.name, User.id).limit(10).distinct()\n`),
  );
});

test("select(use_labels=True) sets the table-name label style", async () => {
  await migrates(
    file(`q = select([User.id], use_labels=True)\n`),
    after(`q = select(User.id).set_label_style(LABEL_STYLE_TABLENAME_PLUS_COL)\n`, "LABEL_STYLE_TABLENAME_PLUS_COL"),
  );
});

test("a select([...]) inside another moves with it", async () => {
  await migrates(file(`q = select([User.id], User.id.in_(select([User.id], User.name == "a")))\n`), after(`q = select(User.id).where(User.id.in_(select(User.id).where(User.name == "a")))\n`));
});

test("insert(t, values) and update(t, cond, values) chain .values() and .where()", async () => {
  await migrates(
    file(`t = User.__table__\ni = insert(t, {"name": "a"})\nu = update(t, t.c.id == 1, {"name": "b"})\nd = delete(t, whereclause=t.c.id == 2)\n`),
    after(`t = User.__table__\ni = insert(t).values({"name": "a"})\nu = update(t).where(t.c.id == 1).values({"name": "b"})\nd = delete(t).where(t.c.id == 2)\n`),
  );
});

test("a table's update(cond) and select(cond) methods chain .where()", async () => {
  await migrates(
    file(`u = User.__table__.update(User.__table__.c.id == 1)\ns = User.__table__.select(User.__table__.c.id == 1)\n`),
    after(`u = User.__table__.update().where(User.__table__.c.id == 1)\ns = User.__table__.select().where(User.__table__.c.id == 1)\n`),
  );
});

test("case([(cond, value)]) takes its whens as positional arguments", async () => {
  await migrates(file(`c = case([(User.id == 1, "one"), (User.id == 2, "two")], else_="many")\n`), after(`c = case((User.id == 1, "one"), (User.id == 2, "two"), else_="many")\n`));
});

test("as_scalar() becomes scalar_subquery()", async () => {
  await migrates(file(`s = select([User.id]).as_scalar()\n`), after(`s = select(User.id).scalar_subquery()\n`));
});

test("a statement's apply_labels() sets the table-name label style", async () => {
  await migrates(
    file(`s = select(User.id).apply_labels()\n`),
    after(`s = select(User.id).set_label_style(LABEL_STYLE_TABLENAME_PLUS_COL)\n`, "LABEL_STYLE_TABLENAME_PLUS_COL"),
  );
});
