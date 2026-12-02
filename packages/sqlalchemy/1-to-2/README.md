# @codemod-models/sqlalchemy-1-to-2

Migrates SQLAlchemy 1.4 code to 2.0. It reads the code with
`@codemod-models/sqlalchemy-1` and, for the opt-in typed and `select()` steps,
writes 2.0 style with `@codemod-models/sqlalchemy-2`.

```sh
codemod run .                                    # in this directory, against a project on SQLAlchemy 1.x
codemod run . --param sqlalchemyVersion=2.0.30   # require another 2.x version (default 2.0)
codemod run . --param typed=true                 # also type declarative classes: Mapped[...] = mapped_column(...)
codemod run . --param select=true                # also turn session.query(...) chains into select()
codemod run . --param typed=true --param optional=union   # T | None instead of Optional[T]
codemod run . --param typed=true --param 'types={"GUID":"uuid:UUID"}'   # the Python type of a custom column type
```

The workflow rewrites `.py` files whose manifest (`pyproject.toml`, `setup.py`,
`setup.cfg`, `Pipfile`, `requirements*.txt`) declares SQLAlchemy 1.x, then
moves that requirement to 2.x. It returns `leftForYou`, one message per place
it couldn't rewrite (file, line and why). [GAPS.md](GAPS.md) lists what it
leaves and why.

Checked end to end on [Mealie](https://github.com/mealie-recipes/mealie) at the
commit before its 2.0 upgrade (SQLAlchemy 1.4, 54 files that import it): see
[Mealie](#mealie) below.

## What it rewrites

| Step | 1.x | 2.0 |
| --- | --- | --- |
| Imports | `from sqlalchemy.ext.declarative import declarative_base, declared_attr` | `from sqlalchemy.orm import ...`; `relation` → `relationship`, `eagerload` → `joinedload` |
| Statements | `select([users.c.id], users.c.active == True, order_by=[users.c.id])` | `select(users.c.id).where(users.c.active == True).order_by(users.c.id)`; the same for `insert(values=)`, `update(whereclause, values)`, `delete(whereclause)` and their method forms |
| | `case([(x == 1, "a")], else_="b")`, `q.as_scalar()`, `apply_labels()` | `case((x == 1, "a"), else_="b")`, `scalar_subquery()`, `set_label_style(LABEL_STYLE_TABLENAME_PLUS_COL)` |
| Executions | `session.execute("SELECT 1")` | `session.execute(text("SELECT 1"))`; driver-style parameters on a connection → `exec_driver_sql()` |
| | `conn.execute(stmt, a=1, b=2)`, `conn.execute(stmt, {...}, {...})` | `conn.execute(stmt, {"a": 1, "b": 2})`, `conn.execute(stmt, [{...}, {...}])` |
| | `rows = engine.execute(q).fetchall()`, `[dict(r) for r in engine.execute(q)]`, `for r in engine.execute(q): ...` | the statement inside `with engine.begin() as conn:`, run on `conn` |
| | `engine.table_names()`, `engine.has_table(t)` | `inspect(engine).get_table_names()`, `.has_table(t)` |
| Autocommit | `with engine.connect() as conn:` that writes and never commits | `with engine.begin() as conn:` |
| Binding | `MetaData(bind=engine)` | `MetaData()`, and `bind=engine` on that metadata's `create_all()`, `drop_all()`, `reflect()` |
| | `Table(..., autoload=True)` | `Table(..., autoload_with=engine)` |
| | `create_engine(url, future=True, convert_unicode=True, encoding="utf8")`, `sessionmaker(autocommit=False, future=True)` | without them |
| Annotations | `items: list[Item] = relationship("Item")`, `ImmutableProperties`, `LegacyRow` | `items: Mapped[list[Item]] = relationship("Item")`, `ReadOnlyProperties`, `Row`; a bare `total: int` on a mapped class gets `__allow_unmapped__ = True` |
| ORM | `joinedload_all("orders.items")`, `joinedload("orders.items")` | `joinedload(User.orders).joinedload(Order.items)`, `defaultload(User.orders).joinedload(Order.items)` |
| | `query.join("orders")`, `session.query(User).get(5)` | `query.join(User.orders)`, `session.get(User, 5)` |
| Rows | `row["name"]`, `row.keys()`, `dict(row)`, `"name" in row` | `row._mapping["name"]`, `row._mapping.keys()`, `dict(row._mapping)`, `"name" in row._mapping` |
| Requirement | `SQLAlchemy = "^1.4.29"`, `sqlalchemy>=1.3,<1.5` | `SQLAlchemy = "^2.0"`, `sqlalchemy>=2.0,<3` |

Opt-in: `typed` gives each declarative class `Mapped[...]` annotations with
`mapped_column()` and typed relationships, and `select` turns each
`session.query()` chain that is run where it's built into
`session.scalars(select(...))` / `session.execute(select(...))`. Both come from
the 2.x model's edits.

```python
# before (1.4)
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relation, joinedload

users = session.query(User).options(joinedload("addresses")).all()
rows = engine.execute(select([users_t.c.name], users_t.c.active == True)).fetchall()
names = [row["name"] for row in rows]

# after (2.0)
from sqlalchemy.orm import declarative_base
from sqlalchemy.orm import relationship, joinedload

users = session.query(User).options(joinedload(User.addresses)).all()
with engine.begin() as conn:
    rows = conn.execute(select(users_t.c.name).where(users_t.c.active == True)).fetchall()
names = [row._mapping["name"] for row in rows]
```

## Mealie

Mealie at commit `91cd009`, the last one on SQLAlchemy 1.4 (54 files import
it, 379 tests run on SQLite). Its own upgrade was a human pull request of 86
files that also moved to typed models and `select()`.

| Run | Time | Files changed | Left for you | Mealie's tests on 2.0.1 |
| --- | --- | --- | --- | --- |
| Default | 42s | 9 | the lockfile, and Alembic's version | 379 pass, the same as on 1.4 |
| `typed=true select=true types={"GUID":"uuid:UUID"}` | 53s | 41 | also 2 queries on a class held in a variable | 379 pass |

The default run covers everything Mealie needed to run on 2.0: `text()`
around SQL strings, the engine executions of its backup exporter (in
comprehensions) inside `with engine.begin()`, `dict(row._mapping)`,
`ImmutableProperties` → `ReadOnlyProperties`, relationships annotated
`list[...]` → `Mapped[list[...]]`, the moved `as_declarative` import and the
dropped `autocommit=False`. The opt-in run also gives 253 columns
`Mapped[...] = mapped_column(...)` and 71 relationships `Mapped[...]`, and
turns 22 of 41 `session.query()` calls into `select()`; the rest are queries
kept and refined later, or on a session the model can't see, which still run on
2.0. One test failed on both 1.4 and 2.0 because the LDAP client isn't
installed here.

## Helpers

`src/index.ts` exports each step's helper so other workflows can compose them.
Each takes a file's root and returns `{ edits, left }`: the edits for
`commitChanges()` and one message per place it left. None of them commits.

| Helper | Does |
| --- | --- |
| `migrateImports(root)`, `MOVED_TO_ORM`, `RENAMED` | `sqlalchemy.ext.declarative` names into `sqlalchemy.orm`; renamed functions and their uses. |
| `migrateStatements(root)`, `SELECT_KEYWORDS` | List and keyword forms of `select`, `insert`, `update`, `delete`, `case`; `as_scalar`, `apply_labels`. |
| `migrateExecutions(root)` | String SQL, parameters, engine execution, engine inspection. |
| `migrateConnectBlocks(root, legacyEngines)` | Writing `connect()` blocks → `begin()`, when the project's engines are 1.x-style. |
| `migrateBinding(root)`, `REMOVED_ENGINE_OPTIONS` | Bound metadata, `autoload`, removed engine and session options. |
| `migrateOrm(root)`, `REMOVED_QUERY_METHODS` | Loader paths, string joins, `Query.get`, rows as mappings. |
| `migrateTyped(root, models, options)`, `modelsByName(paths)` | Typed declarative classes, through the 2.x model. |
| `migrateSelect(root)` | `session.query()` → `select()`, through the 2.x model. |
| `bumpRequirement(path, text, version)`, `MANIFESTS`, `COMPANIONS` | The requirement in a manifest's text, and messages for companion packages. |
| `declaresSqlAlchemy1(path)`, `rewriteFile(file, rewrite)` | Whether a file's manifest declares 1.x; run one helper on a file and commit. |

```ts
import { forEachFile, step } from "codemod/workflow";
import { migrateExecutions, rewriteFile } from "@codemod-models/sqlalchemy-1-to-2";

// Only the executions, for a project that moves the rest by hand.
export default async function main() {
  const run = await step("Rewrite executions", forEachFile({ include: ["**/*.py"], language: "python" }, (file) => rewriteFile(file, migrateExecutions)));
  return { leftForYou: run.outputs.flat() };
}
```

## Tests

```bash
CODEMOD_BINARY=~/codemod/target/debug/codemod npm test
npm run typecheck
```

Every spec runs `workflow.ts` on an inline SQLAlchemy 1.4 project and compares
the files it leaves.
